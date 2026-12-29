require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/db');

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const passwordHash = await bcrypt.hash('ChangeMe123!', 12);

    const users = [
      ['Nguyen Minh Anh', 'buyer.demo@trustledger.local', 'buyer'],
      ['Tran Quoc Bao', 'seller.demo@trustledger.local', 'seller'],
      ['TrustLedger Admin', 'admin.demo@trustledger.local', 'admin']
    ];
    const ids = {};
    for (const [name, email, role] of users) {
      const result = await client.query(
        `INSERT INTO users(full_name,email,password_hash,role,email_verified_at)
         VALUES($1,$2,$3,$4,NOW())
         ON CONFLICT(email) DO UPDATE SET full_name=EXCLUDED.full_name
         RETURNING id`, [name, email, passwordHash, role]
      );
      ids[role] = result.rows[0].id;
    }

    await client.query(
      `INSERT INTO buyer_profiles(user_id, preferences) VALUES($1, $2::jsonb)
       ON CONFLICT(user_id) DO NOTHING`, [ids.buyer, JSON.stringify({ preferred_currency: 'VND' })]
    );
    await client.query(
      `INSERT INTO seller_profiles(user_id,shop_name,shop_description,verification_status)
       VALUES($1,'Bao Store','Cửa hàng mẫu phục vụ kiểm thử TrustLedger','passed')
       ON CONFLICT(user_id) DO NOTHING`, [ids.seller]
    );

    const existingAddress = await client.query(
      `SELECT id FROM addresses WHERE user_id=$1 AND address_line='12 Tran Duy Hung' LIMIT 1`, [ids.buyer]
    );
    let addressId = existingAddress.rows[0]?.id;
    if (!addressId) {
      const addressResult = await client.query(
        `INSERT INTO addresses(user_id,recipient_name,phone,address_line,ward,district,city,country_code,is_default)
         VALUES($1,'Nguyen Minh Anh','0900000001','12 Tran Duy Hung','Trung Hoa','Cau Giay','Ha Noi','VN',TRUE)
         RETURNING id`, [ids.buyer]
      );
      addressId = addressResult.rows[0].id;
    }

    const existingProduct = await client.query(
      `SELECT id FROM products WHERE seller_id=$1 AND name='Tai nghe Bluetooth mẫu' LIMIT 1`, [ids.seller]
    );
    let productId = existingProduct.rows[0]?.id;
    if (!productId) {
      const productResult = await client.query(
        `INSERT INTO products(seller_id,name,description,price,stock_quantity,status)
         VALUES($1,'Tai nghe Bluetooth mẫu','Sản phẩm demo để kiểm thử luồng đặt hàng',590000,20,'active')
         RETURNING id`, [ids.seller]
      );
      productId = productResult.rows[0].id;
    }

    const orderResult = await client.query(
      `INSERT INTO orders(order_code,buyer_id,seller_id,shipping_address_id,subtotal,shipping_fee,total_amount,order_status)
       VALUES('TL-DEMO-0001',$1,$2,$3,590000,30000,620000,'payment_review')
       ON CONFLICT(order_code) DO UPDATE SET updated_at=NOW()
       RETURNING id`, [ids.buyer, ids.seller, addressId]
    );
    const orderId = orderResult.rows[0].id;

    await client.query(
      `INSERT INTO order_address_snapshots(order_id,recipient_name,phone,address_line,ward,district,city,country_code)
       VALUES($1,'Nguyen Minh Anh','0900000001','12 Tran Duy Hung','Trung Hoa','Cau Giay','Ha Noi','VN')
       ON CONFLICT(order_id) DO NOTHING`, [orderId]
    );
    await client.query(
      `INSERT INTO order_items(order_id,product_id,product_name,unit_price,quantity,line_total)
       SELECT $1,$2,'Tai nghe Bluetooth mẫu',590000,1,590000
       WHERE NOT EXISTS (SELECT 1 FROM order_items WHERE order_id=$1)`, [orderId, productId]
    );

    const transactionResult = await client.query(
      `INSERT INTO transactions(order_id,transaction_reference,amount,payment_method,payment_status)
       VALUES($1,'TL-TXN-DEMO-0001',620000,'bank_transfer','under_review')
       ON CONFLICT(transaction_reference) DO UPDATE SET payment_status=EXCLUDED.payment_status
       RETURNING id`, [orderId]
    );
    const transactionId = transactionResult.rows[0].id;

    await client.query(
      `INSERT INTO payment_evidence(transaction_id,submitted_by,file_url,evidence_type)
       SELECT $1,$2,'https://example.invalid/demo-payment-proof.png','image'
       WHERE NOT EXISTS (SELECT 1 FROM payment_evidence WHERE transaction_id=$1)`, [transactionId, ids.buyer]
    );
    await client.query(
      `INSERT INTO verification_checks(transaction_id,check_type,result,score,details)
       SELECT $1,'format_and_metadata','needs_manual_review',65,'{"demo":true,"note":"Sample evidence; not proof of actual payment"}'::jsonb
       WHERE NOT EXISTS (SELECT 1 FROM verification_checks WHERE transaction_id=$1)`, [transactionId]
    );
    await client.query(
      `INSERT INTO verifications(transaction_id,reviewer_id,verification_method,verification_status,reason)
       SELECT $1,NULL,'automated','needs_manual_review','Demo record: requires manual review'
       WHERE NOT EXISTS (SELECT 1 FROM verifications WHERE transaction_id=$1)`, [transactionId]
    );
    await client.query(
      `INSERT INTO notifications(user_id,title,message,notification_type,reference_type,reference_id)
       SELECT $1,'Đơn hàng đang chờ xác minh','Bằng chứng thanh toán của đơn TL-DEMO-0001 đang được kiểm tra.','transaction','transaction',$2
       WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id=$1 AND reference_id=$2)`, [ids.buyer, transactionId]
    );

    await client.query('COMMIT');
    console.log('Seed completed. Demo accounts: buyer.demo@trustledger.local, seller.demo@trustledger.local, admin.demo@trustledger.local');
    console.log('Demo password for all accounts: ChangeMe123! (development only; change before any real deployment).');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((error) => { console.error(error); process.exit(1); });
