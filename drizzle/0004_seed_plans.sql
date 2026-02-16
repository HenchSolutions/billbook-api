-- Seed default subscription plans
INSERT INTO plans (name, description, price, currency, invoice_limit, user_limit, storage_limit_gb, is_active)
VALUES
  ('Free', 'Perfect for testing and small businesses - Free forever', 0.00, 'INR', 10, 1, 1, true),
  ('Starter', 'Ideal for growing businesses', 499.00, 'INR', 100, 3, 5, true),
  ('Professional', 'For established businesses with higher volume', 999.00, 'INR', 500, 10, 20, true),
  ('Enterprise', 'Unlimited everything for large organizations', 2499.00, 'INR', -1, -1, 100, true)
ON CONFLICT DO NOTHING;
