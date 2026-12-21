CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, cuisine TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '', lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL,
  rating DOUBLE PRECISION NOT NULL, open_hours TEXT NOT NULL, is_open BOOLEAN NOT NULL, price_band INT NOT NULL
);
CREATE INDEX IF NOT EXISTS restaurants_city_idx ON restaurants(city);
CREATE TABLE IF NOT EXISTS dishes (
  id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants(id), name TEXT NOT NULL,
  veg_type TEXT NOT NULL, jain_friendly BOOLEAN NOT NULL, spice_level INT NOT NULL,
  allergens JSONB NOT NULL DEFAULT '[]', price INT NOT NULL, prep_minutes INT NOT NULL, rating DOUBLE PRECISION NOT NULL
);
CREATE INDEX IF NOT EXISTS dishes_rest_idx ON dishes(restaurant_id);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT NOT NULL DEFAULT '', password_hash TEXT,
  address TEXT NOT NULL DEFAULT '', city TEXT NOT NULL, lat DOUBLE PRECISION, lng DOUBLE PRECISION,
  diet TEXT NOT NULL DEFAULT 'nonveg', allergens JSONB NOT NULL DEFAULT '[]', budget INT NOT NULL DEFAULT 1000,
  is_eval BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS carts (user_id TEXT PRIMARY KEY REFERENCES users(id), restaurant_id TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS cart_items (
  user_id TEXT NOT NULL REFERENCES users(id), dish_id TEXT NOT NULL REFERENCES dishes(id), quantity INT NOT NULL,
  PRIMARY KEY (user_id, dish_id)
);
CREATE TABLE IF NOT EXISTS confirmations (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), cart_hash TEXT NOT NULL, snapshot JSONB NOT NULL,
  total INT NOT NULL, warnings JSONB NOT NULL DEFAULT '[]', expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE, yes_count INT NOT NULL DEFAULT 0,
  shown_turn INT, last_yes_turn INT NOT NULL DEFAULT -1, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), restaurant_id TEXT NOT NULL,
  items JSONB NOT NULL, total INT NOT NULL, eta_minutes INT NOT NULL, prep_minutes INT NOT NULL,
  status TEXT NOT NULL, placed_at TIMESTAMPTZ NOT NULL DEFAULT now(), cancelled_at TIMESTAMPTZ, delivery_address TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id);
