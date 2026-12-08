-- Migration v9.3: material_cost model + confirmed purchase delete reversal hardening
-- Execute after migrate-v9.2-order-items-cost-physical-cutover.sql

-- ============================================================
-- 0. Pre-check
-- ============================================================
DO $$
BEGIN
  IF public.get_app_schema_version() < '9.2.0' THEN
    RAISE EXCEPTION 'Migration v9.2.0 must be applied before v9.3.0';
  END IF;
END $$;

-- ============================================================
-- 1. products.material_cost
-- ============================================================
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS material_cost NUMERIC(10, 2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.products.material_cost IS '长期维护的辅料成本（元），参与商品成本公式';

-- ============================================================
-- 2. Rebuild purchase cumulative-cost formula
--    新公式: (累计采购成本 + 一次性成本 + 辅料成本) / 累计数量
-- ============================================================
CREATE OR REPLACE FUNCTION public.recalc_product_cumulative_from_purchase(
  p_product_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_cum_qty INTEGER := 0;
  v_new_cum_cost NUMERIC(14, 2) := 0;
  v_one_time_cost NUMERIC(10, 2) := 0;
  v_material_cost NUMERIC(10, 2) := 0;
  v_new_product_cost NUMERIC(10, 2);
BEGIN
  IF p_product_id IS NULL THEN
    RETURN;
  END IF;

  SELECT
    COALESCE(SUM(COALESCE(poi.delivered_quantity, 0)), 0)::INTEGER,
    ROUND(COALESCE(SUM(COALESCE(poi.line_total, 0)), 0), 2)
  INTO v_new_cum_qty, v_new_cum_cost
  FROM public.purchase_order_items poi
  WHERE poi.product_id = p_product_id
    AND COALESCE(poi.delivered_quantity, 0) > 0;

  SELECT COALESCE(p.one_time_cost, 0), COALESCE(p.material_cost, 0)
  INTO v_one_time_cost, v_material_cost
  FROM public.products p
  WHERE p.id = p_product_id;

  IF v_new_cum_qty > 0 THEN
    v_new_product_cost := ROUND(
      (v_new_cum_cost + v_one_time_cost + v_material_cost) / v_new_cum_qty::NUMERIC,
      2
    );

    UPDATE public.products p
    SET cumulative_cost_quantity = v_new_cum_qty,
        cumulative_cost_amount = v_new_cum_cost,
        cost = v_new_product_cost,
        updated_at = NOW()
    WHERE p.id = p_product_id;

    UPDATE public.order_items oi
    SET unit_cost = v_new_product_cost
    WHERE oi.product_id = p_product_id;
  ELSE
    UPDATE public.products p
    SET cumulative_cost_quantity = 0,
        cumulative_cost_amount = 0,
        cost = NULL,
        updated_at = NOW()
    WHERE p.id = p_product_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.recalc_product_cumulative_from_purchase(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.recalc_product_cost_from_extra_cost_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_product_cost NUMERIC(10, 2);
BEGIN
  IF NEW.one_time_cost IS NOT DISTINCT FROM OLD.one_time_cost
     AND NEW.material_cost IS NOT DISTINCT FROM OLD.material_cost THEN
    RETURN NEW;
  END IF;

  IF COALESCE(NEW.cumulative_cost_quantity, 0) > 0 THEN
    v_new_product_cost := ROUND(
      (
        COALESCE(NEW.cumulative_cost_amount, 0)
        + COALESCE(NEW.one_time_cost, 0)
        + COALESCE(NEW.material_cost, 0)
      )
      / NEW.cumulative_cost_quantity::NUMERIC,
      2
    );
  ELSE
    v_new_product_cost := NULL;
  END IF;

  UPDATE public.products p
  SET cost = v_new_product_cost,
      updated_at = NOW()
  WHERE p.id = NEW.id
    AND p.cost IS DISTINCT FROM v_new_product_cost;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_update_product_cost_from_one_time_cost ON public.products;
DROP TRIGGER IF EXISTS trg_update_product_cost_from_extra_cost ON public.products;

CREATE TRIGGER trg_update_product_cost_from_extra_cost
AFTER UPDATE OF one_time_cost, material_cost ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.recalc_product_cost_from_extra_cost_change();

-- ============================================================
-- 3. delete_purchase_order_v2
--    已确认进货删单：库存回退写日志 + 采购成本红冲（不删原流水）
-- ============================================================
CREATE OR REPLACE FUNCTION public.delete_purchase_order_v2(
  p_purchase_order_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role TEXT;
  v_order public.purchase_orders%ROWTYPE;
  v_store_name TEXT;
  v_affected_product_ids UUID[] := ARRAY[]::UUID[];
  v_pid UUID;
  v_purchase_category_id UUID;
  v_existing_expense_amount NUMERIC(12, 2) := 0;
  v_has_delivered BOOLEAN := FALSE;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION '未登录';
  END IF;

  SELECT role INTO v_actor_role
  FROM public.profiles
  WHERE id = v_actor_id;

  IF v_actor_role IS NULL THEN
    RAISE EXCEPTION '用户资料不存在';
  END IF;

  IF v_actor_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION '当前账号无删除进货单权限';
  END IF;

  IF p_purchase_order_id IS NULL THEN
    RAISE EXCEPTION '进货单ID不能为空';
  END IF;

  SELECT * INTO v_order
  FROM public.purchase_orders
  WHERE id = p_purchase_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '进货单不存在';
  END IF;

  SELECT s.name INTO v_store_name
  FROM public.stores s
  WHERE s.id = v_order.store_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '店铺不存在';
  END IF;

  SELECT COALESCE(ARRAY_AGG(DISTINCT poi.product_id), ARRAY[]::UUID[])
  INTO v_affected_product_ids
  FROM public.purchase_order_items poi
  WHERE poi.purchase_order_id = p_purchase_order_id;

  SELECT EXISTS (
    SELECT 1
    FROM public.purchase_order_items poi
    WHERE poi.purchase_order_id = p_purchase_order_id
      AND COALESCE(poi.delivered_quantity, 0) > 0
  ) INTO v_has_delivered;

  IF v_store_name = '云窗' THEN
    WITH delivered AS (
      SELECT poi.product_id, COALESCE(SUM(poi.delivered_quantity), 0)::INTEGER AS delivered_qty
      FROM public.purchase_order_items poi
      WHERE poi.purchase_order_id = p_purchase_order_id
        AND poi.delivered_quantity > 0
      GROUP BY poi.product_id
    ), updated AS (
      UPDATE public.inventory i
      SET quantity = i.quantity - d.delivered_qty,
          updated_at = NOW()
      FROM delivered d
      WHERE i.product_id = d.product_id
      RETURNING
        i.product_id,
        (i.quantity + d.delivered_qty) AS before_quantity,
        i.quantity AS after_quantity,
        d.delivered_qty
    )
    INSERT INTO public.inventory_logs (
      product_id,
      operator_id,
      action,
      delta_quantity,
      before_quantity,
      after_quantity,
      note
    )
    SELECT
      u.product_id,
      v_actor_id,
      'manual_adjust',
      -u.delivered_qty,
      u.before_quantity,
      u.after_quantity,
      FORMAT(
        '删单回滚(进货确认-总仓)；purchase_order_id=%s；store_id=%s',
        p_purchase_order_id,
        v_order.store_id
      )
    FROM updated u;
  ELSE
    WITH delivered AS (
      SELECT poi.product_id, COALESCE(SUM(poi.delivered_quantity), 0)::INTEGER AS delivered_qty
      FROM public.purchase_order_items poi
      WHERE poi.purchase_order_id = p_purchase_order_id
        AND poi.delivered_quantity > 0
      GROUP BY poi.product_id
    ), updated AS (
      UPDATE public.store_inventory si
      SET quantity = si.quantity - d.delivered_qty,
          updated_at = NOW()
      FROM delivered d
      WHERE si.store_id = v_order.store_id
        AND si.product_id = d.product_id
      RETURNING
        si.product_id,
        (si.quantity + d.delivered_qty) AS before_quantity,
        si.quantity AS after_quantity,
        d.delivered_qty
    )
    INSERT INTO public.inventory_logs (
      product_id,
      operator_id,
      store_id,
      action,
      delta_quantity,
      before_quantity,
      after_quantity,
      note
    )
    SELECT
      u.product_id,
      v_actor_id,
      v_order.store_id,
      'manual_adjust',
      -u.delivered_qty,
      u.before_quantity,
      u.after_quantity,
      FORMAT(
        '删单回滚(进货确认-店铺池)；purchase_order_id=%s；store_id=%s',
        p_purchase_order_id,
        v_order.store_id
      )
    FROM updated u;
  END IF;

  SELECT id INTO v_purchase_category_id
  FROM public.finance_categories
  WHERE name = '采购成本'
    AND type = 'expense';

  IF v_purchase_category_id IS NOT NULL THEN
    SELECT COALESCE(SUM(ft.amount), 0)
    INTO v_existing_expense_amount
    FROM public.financial_transactions ft
    WHERE ft.source_purchase_order_id = p_purchase_order_id
      AND ft.transaction_type = 'expense'
      AND ft.category_id = v_purchase_category_id;

    IF v_has_delivered AND v_existing_expense_amount > 0 THEN
      INSERT INTO public.financial_transactions (
        transaction_type,
        category_id,
        amount,
        transaction_date,
        store_id,
        city_id,
        supplier_id,
        product_id,
        description,
        created_by,
        source_purchase_order_id
      ) VALUES (
        'expense',
        v_purchase_category_id,
        -ROUND(v_existing_expense_amount, 2),
        CURRENT_DATE,
        v_order.store_id,
        v_order.city_id,
        v_order.supplier_id,
        NULL,
        FORMAT('进货删单红冲；purchase_order_id=%s', p_purchase_order_id),
        v_actor_id,
        p_purchase_order_id
      );
    END IF;
  END IF;

  DELETE FROM public.purchase_orders
  WHERE id = p_purchase_order_id;

  FOREACH v_pid IN ARRAY v_affected_product_ids
  LOOP
    PERFORM public.recalc_product_cumulative_from_purchase(v_pid);
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_purchase_order_v2(UUID) TO authenticated;

-- ============================================================
-- 4. Bump schema version
-- ============================================================
INSERT INTO public.app_schema_meta (key, value)
VALUES ('schema_version', '9.3.0')
ON CONFLICT (key)
DO UPDATE SET
  value = EXCLUDED.value,
  updated_at = NOW();
