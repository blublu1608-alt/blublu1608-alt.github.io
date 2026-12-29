const { pool } = require('../config/db');

async function buyerOverview(userId) {
  const [stats, orders, notifications] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total_orders,
      COUNT(*) FILTER (WHERE order_status IN ('pending','awaiting_payment','payment_review','confirmed','processing','shipped','delivered'))::int AS active_orders,
      COUNT(*) FILTER (WHERE order_status='completed')::int AS completed_orders,
      COALESCE(SUM(total_amount) FILTER (WHERE order_status IN ('completed','delivered')),0)::numeric(14,2) AS completed_spend
      FROM orders WHERE buyer_id=$1`, [userId]),
    pool.query(`SELECT o.id,o.order_code,o.total_amount,o.order_status,o.created_at,
      u.full_name AS seller_name,
      (SELECT t.payment_status FROM transactions t WHERE t.order_id=o.id ORDER BY t.created_at DESC LIMIT 1) AS payment_status,
      (SELECT s.shipment_status FROM shipments s WHERE s.order_id=o.id LIMIT 1) AS shipment_status
      FROM orders o JOIN users u ON u.id=o.seller_id WHERE o.buyer_id=$1
      ORDER BY o.created_at DESC LIMIT 8`, [userId]),
    pool.query(`SELECT id,title,message,notification_type,is_read,created_at FROM notifications
      WHERE user_id=$1 ORDER BY created_at DESC LIMIT 5`, [userId])
  ]);
  return { stats: stats.rows[0], orders: orders.rows, notifications: notifications.rows };
}

async function sellerOverview(userId) {
  const [stats, orders, products, notifications] = await Promise.all([
    pool.query(`SELECT
      (SELECT COUNT(*)::int FROM products WHERE seller_id=$1) AS total_products,
      (SELECT COUNT(*)::int FROM products WHERE seller_id=$1 AND status='active') AS active_products,
      (SELECT COUNT(*)::int FROM orders WHERE seller_id=$1) AS total_orders,
      (SELECT COUNT(*)::int FROM orders WHERE seller_id=$1 AND order_status IN ('pending','payment_review','confirmed','processing')) AS open_orders,
      (SELECT COALESCE(SUM(t.amount),0)::numeric(14,2) FROM transactions t JOIN orders o ON o.id=t.order_id WHERE o.seller_id=$1 AND t.payment_status='verified') AS verified_revenue`, [userId]),
    pool.query(`SELECT o.id,o.order_code,o.total_amount,o.order_status,o.created_at,
      u.full_name AS buyer_name,
      (SELECT t.payment_status FROM transactions t WHERE t.order_id=o.id ORDER BY t.created_at DESC LIMIT 1) AS payment_status,
      (SELECT string_agg(oi.product_name || ' × ' || oi.quantity, ', ') FROM order_items oi WHERE oi.order_id=o.id) AS items
      FROM orders o JOIN users u ON u.id=o.buyer_id WHERE o.seller_id=$1
      ORDER BY o.created_at DESC LIMIT 8`, [userId]),
    pool.query(`SELECT id,name,price,stock_quantity,status,created_at FROM products WHERE seller_id=$1 ORDER BY created_at DESC LIMIT 8`, [userId]),
    pool.query(`SELECT id,title,message,notification_type,is_read,created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 5`, [userId])
  ]);
  return { stats: stats.rows[0], orders: orders.rows, products: products.rows, notifications: notifications.rows };
}

async function adminOverview() {
  const [stats, queue, disputes, users, recentOrders] = await Promise.all([
    pool.query(`SELECT
      (SELECT COUNT(*)::int FROM users) AS total_users,
      (SELECT COUNT(*)::int FROM orders) AS total_orders,
      (SELECT COUNT(*)::int FROM transactions WHERE payment_status IN ('submitted','under_review')) AS pending_verifications,
      (SELECT COUNT(*)::int FROM disputes WHERE dispute_status IN ('open','under_review')) AS open_disputes,
      (SELECT COALESCE(SUM(amount),0)::numeric(14,2) FROM transactions WHERE payment_status='verified') AS verified_volume`),
    pool.query(`SELECT t.id AS transaction_id,t.transaction_reference,t.amount,t.payment_method,t.payment_status,
      o.order_code,o.order_status,b.full_name AS buyer_name,s.full_name AS seller_name,
      (SELECT v.verification_status FROM verifications v WHERE v.transaction_id=t.id ORDER BY v.created_at DESC LIMIT 1) AS latest_check,
      t.created_at FROM transactions t JOIN orders o ON o.id=t.order_id
      JOIN users b ON b.id=o.buyer_id JOIN users s ON s.id=o.seller_id
      WHERE t.payment_status IN ('submitted','under_review')
      ORDER BY t.created_at ASC LIMIT 12`),
    pool.query(`SELECT d.id,d.reason,d.description,d.dispute_status,d.created_at,o.order_code,
      u.full_name AS opened_by FROM disputes d JOIN orders o ON o.id=d.order_id
      JOIN users u ON u.id=d.created_by WHERE d.dispute_status IN ('open','under_review')
      ORDER BY d.created_at ASC LIMIT 8`),
    pool.query(`SELECT id,full_name,email,role,is_active,created_at FROM users ORDER BY created_at DESC LIMIT 8`),
    pool.query(`SELECT o.order_code,o.total_amount,o.order_status,o.created_at,b.full_name AS buyer_name,s.full_name AS seller_name
      FROM orders o JOIN users b ON b.id=o.buyer_id JOIN users s ON s.id=o.seller_id
      ORDER BY o.created_at DESC LIMIT 6`)
  ]);
  return { stats: stats.rows[0], verificationQueue: queue.rows, disputes: disputes.rows, users: users.rows, recentOrders: recentOrders.rows };
}

async function getOverview(req, res, next) {
  try {
    let data;
    if (req.user.role === 'buyer') data = await buyerOverview(req.user.id);
    else if (req.user.role === 'seller') data = await sellerOverview(req.user.id);
    else data = await adminOverview();
    res.json({ success: true, role: req.user.role, user: req.user, data });
  } catch (error) { next(error); }
}

async function createProduct(req, res, next) {
  try {
    const { name, description = '', price, stockQuantity = 0 } = req.body || {};
    const numericPrice = Number(price);
    const stock = Number(stockQuantity);
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 255 || !Number.isFinite(numericPrice) || numericPrice < 0 || !Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({ success: false, message: 'Enter a valid product name, price and stock quantity.' });
    }
    const result = await pool.query(`INSERT INTO products(seller_id,name,description,price,stock_quantity,status)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING id,name,description,price,stock_quantity,status,created_at`,
      [req.user.id, name.trim(), String(description).slice(0,4000), numericPrice, stock, stock > 0 ? 'active' : 'out_of_stock']);
    await pool.query(`INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,new_values) VALUES($1,'product.create','product',$2,$3::jsonb)`,
      [req.user.id, result.rows[0].id, JSON.stringify({ name: result.rows[0].name })]);
    res.status(201).json({ success: true, product: result.rows[0] });
  } catch (error) { next(error); }
}

async function updateProduct(req, res, next) {
  try {
    const { name, price, stockQuantity, status } = req.body || {};
    if (price !== undefined && (!Number.isFinite(Number(price)) || Number(price) < 0)) {
      return res.status(400).json({ success: false, message: 'Price must be a non-negative number.' });
    }
    if (stockQuantity !== undefined && (!Number.isInteger(Number(stockQuantity)) || Number(stockQuantity) < 0)) {
      return res.status(400).json({ success: false, message: 'Stock quantity must be a non-negative integer.' });
    }
    if (status !== undefined && !['draft','active','inactive','out_of_stock'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid product status.' });
    }
    const result = await pool.query(`UPDATE products SET
      name=COALESCE($3,name), price=COALESCE($4,price), stock_quantity=COALESCE($5,stock_quantity),
      status=COALESCE($6,status), updated_at=NOW()
      WHERE id=$1 AND seller_id=$2
      RETURNING id,name,price,stock_quantity,status`,
      [req.params.id, req.user.id, typeof name === 'string' && name.trim() ? name.trim() : null,
       price === undefined ? null : Number(price), stockQuantity === undefined ? null : Number(stockQuantity), status || null]);
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Product not found.' });
    res.json({ success: true, product: result.rows[0] });
  } catch (error) { next(error); }
}

async function updateSellerOrder(req, res, next) {
  const { status } = req.body || {};
  if (!['processing','shipped'].includes(status)) return res.status(400).json({ success: false, message: 'Unsupported order status.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query('SELECT id,order_status FROM orders WHERE id=$1 AND seller_id=$2 FOR UPDATE', [req.params.id, req.user.id]);
    const order = found.rows[0];
    if (!order) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Order not found.' }); }
    const allowed = (order.order_status === 'confirmed' && status === 'processing') || (order.order_status === 'processing' && status === 'shipped');
    if (!allowed) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: `Cannot move order from ${order.order_status} to ${status}.` }); }
    await client.query('UPDATE orders SET order_status=$1,updated_at=NOW() WHERE id=$2', [status, order.id]);
    if (status === 'shipped') {
      await client.query(`INSERT INTO shipments(order_id,shipment_status,shipped_at) VALUES($1,'shipped',NOW())
        ON CONFLICT(order_id) DO UPDATE SET shipment_status='shipped',shipped_at=COALESCE(shipments.shipped_at,NOW())`, [order.id]);
    }
    await client.query(`INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,new_values) VALUES($1,'order.status_update','order',$2,$3::jsonb)`, [req.user.id, order.id, JSON.stringify({ from: order.order_status, to: status })]);
    await client.query('COMMIT');
    res.json({ success: true, message: 'Order updated.', orderId: order.id, status });
  } catch (error) { await client.query('ROLLBACK'); next(error); }
  finally { client.release(); }
}

async function reviewTransaction(req, res, next) {
  const { decision, reason = '' } = req.body || {};
  if (!['verified','rejected'].includes(decision)) return res.status(400).json({ success: false, message: 'Decision must be verified or rejected.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(`SELECT t.id,t.order_id,t.payment_status,o.order_status FROM transactions t
      JOIN orders o ON o.id=t.order_id WHERE t.id=$1 FOR UPDATE OF t,o`, [req.params.id]);
    const tx = found.rows[0];
    if (!tx) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Transaction not found.' }); }
    if (!['submitted','under_review'].includes(tx.payment_status)) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, message: 'This transaction is not awaiting review.' }); }
    await client.query(`INSERT INTO verifications(transaction_id,reviewer_id,verification_method,verification_status,reason)
      VALUES($1,$2,'manual',$3,$4)`, [tx.id, req.user.id, decision === 'verified' ? 'passed' : 'failed', String(reason).slice(0,2000)]);
    await client.query('UPDATE transactions SET payment_status=$1,paid_at=CASE WHEN $1=\'verified\' THEN NOW() ELSE paid_at END WHERE id=$2', [decision, tx.id]);
    if (decision === 'verified' && ['payment_review','awaiting_payment','pending'].includes(tx.order_status)) {
      await client.query("UPDATE orders SET order_status='confirmed',updated_at=NOW() WHERE id=$1", [tx.order_id]);
    }
    if (decision === 'rejected') {
      await client.query("UPDATE orders SET order_status='awaiting_payment',updated_at=NOW() WHERE id=$1 AND order_status='payment_review'", [tx.order_id]);
    }
    await client.query(`INSERT INTO notifications(user_id,title,message,notification_type,reference_type,reference_id)
      SELECT buyer_id,$2,$3,'transaction','transaction',$1 FROM orders WHERE id=$4`,
      [tx.id, decision === 'verified' ? 'Payment verified' : 'Payment needs attention', decision === 'verified' ? 'Your payment has been verified. The seller can now process your order.' : 'Your payment evidence was not approved. Please review the order and submit updated information.', tx.order_id]);
    await client.query(`INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,new_values) VALUES($1,'transaction.manual_review','transaction',$2,$3::jsonb)`,
      [req.user.id, tx.id, JSON.stringify({ decision, reason })]);
    await client.query('COMMIT');
    res.json({ success: true, message: `Transaction ${decision}.`, transactionId: tx.id, status: decision });
  } catch (error) { await client.query('ROLLBACK'); next(error); }
  finally { client.release(); }
}

async function confirmDelivery(req, res, next) {
  try {
    const result = await pool.query(`UPDATE orders SET order_status='completed',updated_at=NOW()
      WHERE id=$1 AND buyer_id=$2 AND order_status='delivered' RETURNING id,order_code,order_status`, [req.params.id, req.user.id]);
    if (!result.rowCount) return res.status(409).json({ success: false, message: 'Only your delivered orders can be completed.' });
    res.json({ success: true, order: result.rows[0] });
  } catch (error) { next(error); }
}

module.exports = { getOverview, createProduct, updateProduct, updateSellerOrder, reviewTransaction, confirmDelivery };
