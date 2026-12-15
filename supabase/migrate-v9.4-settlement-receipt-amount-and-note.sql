-- Migration v9.4: settlement amount/note editable + receipt confirmation RPC
-- Execute after migrate-v9.3-purchase-delete-reversal-and-material-cost.sql

-- ============================================================
-- 0. Pre-check
-- ============================================================
DO $$
BEGIN
  IF public.get_app_schema_version() < '9.3.0' THEN
    RAISE EXCEPTION 'Migration v9.3.0 must be applied before v9.4.0';
  END IF;
END $$;

-- ============================================================
-- 1. Pending settlement amount/note update RPC
-- ============================================================
DROP FUNCTION IF EXISTS public.set_settlement_payment_meta_atomic(UUID, NUMERIC, TEXT);

CREATE OR REPLACE FUNCTION public.set_settlement_payment_meta_atomic(
  p_order_id UUID,
  p_total_amount NUMERIC DEFAULT NULL,
  p_payment_note TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role TEXT;
  v_order public.orders%ROWTYPE;
  v_target_amount NUMERIC(12, 2);
  v_note TEXT := NULLIF(BTRIM(COALESCE(p_payment_note, '')), '');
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

  IF v_actor_role NOT IN ('admin', 'super_admin', 'finance') THEN
    RAISE EXCEPTION '当前角色无结算改单权限';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '订单不存在';
  END IF;

  IF COALESCE(v_order.order_kind::TEXT, 'distribution') <> 'settlement' THEN
    RAISE EXCEPTION '不是结算单';
  END IF;

  IF v_order.confirmed_at IS NOT NULL OR v_order.status <> 'pending' THEN
    RAISE EXCEPTION '已到账结算单不可修改';
  END IF;

  v_target_amount := ROUND(COALESCE(p_total_amount, v_order.payment_amount, v_order.total_discount_amount, 0), 2);
  IF v_target_amount <= 0 THEN
    RAISE EXCEPTION '结算金额必须大于0';
  END IF;

  UPDATE public.orders
  SET total_discount_amount = v_target_amount,
      payment_amount = v_target_amount,
      payment_note = v_note
  WHERE id = p_order_id;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id;

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_settlement_payment_meta_atomic(UUID, NUMERIC, TEXT) TO authenticated;

-- ============================================================
-- 2. Settlement receipt confirmation RPC
-- ============================================================
DROP FUNCTION IF EXISTS public.confirm_settlement_receipt_atomic(UUID);

CREATE OR REPLACE FUNCTION public.confirm_settlement_receipt_atomic(
  p_order_id UUID
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role TEXT;
  v_order public.orders%ROWTYPE;
  v_store_city UUID;
  v_store_status TEXT;
  v_category_id UUID;
  v_income_amount DECIMAL(12, 2) := 0;
  v_confirmed_at TIMESTAMP WITH TIME ZONE := NOW();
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
    RAISE EXCEPTION '当前角色无确认结算单权限';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '订单不存在';
  END IF;

  IF COALESCE(v_order.order_kind::TEXT, 'distribution') <> 'settlement' THEN
    RAISE EXCEPTION '不是结算单';
  END IF;

  IF v_order.confirmed_at IS NOT NULL THEN
    RAISE EXCEPTION '结算单已确认，不能重复确认';
  END IF;

  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION '结算单状态不可确认';
  END IF;

  IF COALESCE(v_order.payment_status, 'pending') <> 'pending' THEN
    RAISE EXCEPTION '结算单支付状态不可确认';
  END IF;

  IF v_order.store_id IS NULL THEN
    RAISE EXCEPTION '结算单未绑定店铺';
  END IF;

  SELECT s.city_id, s.status
  INTO v_store_city, v_store_status
  FROM public.stores s
  WHERE s.id = v_order.store_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '店铺不存在';
  END IF;

  IF v_store_status <> 'active' THEN
    RAISE EXCEPTION '店铺已停用';
  END IF;

  SELECT id INTO v_category_id
  FROM public.finance_categories
  WHERE name = '线下店铺回款'
    AND type = 'income';

  IF v_category_id IS NULL THEN
    RAISE EXCEPTION '线下店铺回款分类不存在';
  END IF;

  v_income_amount := ROUND(COALESCE(v_order.payment_amount, v_order.total_discount_amount, 0), 2);
  IF v_income_amount <= 0 THEN
    SELECT COALESCE(SUM(COALESCE(oi.discount_price, oi.retail_price, 0) * oi.quantity), 0)::DECIMAL(12, 2)
    INTO v_income_amount
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id;
  END IF;

  IF v_income_amount <= 0 THEN
    RAISE EXCEPTION '结算金额必须大于0';
  END IF;

  UPDATE public.orders
  SET status = 'accepted',
      payment_status = 'paid',
      payment_paid_at = COALESCE(payment_paid_at, v_confirmed_at),
      confirmed_at = v_confirmed_at,
      city_id = v_store_city,
      payment_amount = v_income_amount,
      total_discount_amount = v_income_amount
  WHERE id = p_order_id;

  INSERT INTO public.financial_transactions (
    transaction_type,
    category_id,
    amount,
    transaction_date,
    store_id,
    city_id,
    channel_name,
    description,
    is_recurring,
    created_by,
    source_order_id
  ) VALUES (
    'income',
    v_category_id,
    v_income_amount,
    v_confirmed_at::date,
    v_order.store_id,
    v_store_city,
    'offline_settlement',
    FORMAT('结算单到账确认；order_id=%s；store_id=%s', p_order_id, v_order.store_id),
    FALSE,
    v_actor_id,
    p_order_id
  );

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id;

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_settlement_receipt_atomic(UUID) TO authenticated;

-- ============================================================
-- 3. Bump schema version
-- ============================================================
INSERT INTO public.app_schema_meta (key, value)
VALUES ('schema_version', '9.4.0')
ON CONFLICT (key)
DO UPDATE SET
  value = EXCLUDED.value,
  updated_at = NOW();
