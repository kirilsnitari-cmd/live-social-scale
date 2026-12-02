-- Sports core: tennis / padel courts for map and booking.
-- Coordinates are approximate for major venues; refine later via geocoding.

CREATE TABLE IF NOT EXISTS public.courts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  city text DEFAULT 'Moscow',
  district text,
  lat double precision,
  lng double precision,
  sport text DEFAULT 'tennis', -- tennis | padel | both
  surface text, -- hard | clay | grass | carpet | mixed
  indoor boolean DEFAULT false,
  outdoor boolean DEFAULT true,
  phone text,
  website text,
  notes text,
  status text DEFAULT 'active', -- active | inactive
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS courts_city_idx ON public.courts (city);
CREATE INDEX IF NOT EXISTS courts_lat_lng_idx ON public.courts (lat, lng);
CREATE INDEX IF NOT EXISTS courts_sport_idx ON public.courts (sport);

ALTER TABLE public.courts ENABLE ROW LEVEL SECURITY;

-- Public read for active courts
CREATE POLICY "courts_public_read" ON public.courts
  FOR SELECT USING (status = 'active');

-- Seed major Moscow tennis venues (approx coordinates)
INSERT INTO public.courts (name, address, district, lat, lng, sport, surface, indoor, outdoor, phone, notes) VALUES
  ('Национальный теннисный центр им. Самаранча', 'Ленинградское шоссе, вл. 45/47', 'САО', 55.849, 37.480, 'tennis', 'mixed', true, true, '+7 (499) 283-91-19', '10 outdoor clay + 4 indoor hard'),
  ('Дворец тенниса Лужники', 'ул. Лужники, 24 стр. 21', 'ЦАО', 55.715, 37.553, 'tennis', 'mixed', true, true, NULL, '12 indoor + 8 outdoor'),
  ('Теннисный центр Спартак', 'Майский просек, 7', 'ВАО', 55.794, 37.672, 'tennis', 'mixed', true, true, '+7 (495) 120-58-38', 'Large center in Sokolniki'),
  ('Динамо-центр', 'ул. Петровка, 26', 'ЦАО', 55.765, 37.615, 'tennis', 'mixed', true, true, NULL, '6 indoor + 6 outdoor'),
  ('Эйс-клуб', 'ул. Флотская, 15 стр. 2', 'САО', 55.855, 37.485, 'tennis', 'hard', true, false, '+7 (495) 221-64-62', 'Indoor'),
  ('Tennis Park', 'Рязанский проспект, 4', 'ЮВАО', 55.716, 37.793, 'tennis', 'hard', true, false, '+7 (495) 287-39-00', NULL),
  ('ZASPORT Tennis Club', '1-я Останкинская, 7А', 'СВАО', 55.822, 37.620, 'tennis', NULL, NULL, NULL, '+7 (916) 585-66-64', NULL),
  ('Tennisteam Вернадского', 'пр. Вернадского, 97к2', 'ЮЗАО', 55.665, 37.505, 'tennis', NULL, NULL, NULL, '+7 (495) 291-07-38', NULL),
  ('MAJOR', 'Электролитный проезд, 3 стр. 2', 'ЮАО', 55.690, 37.650, 'tennis', 'hard', true, false, '+7 (916) 780-65-65', NULL),
  ('Мультиспорт Лужники', 'ул. Лужники, 24 стр. 10', 'ЦАО', 55.715, 37.555, 'tennis', 'hard', true, false, NULL, '6 indoor'),
  ('Детская Академия Тарпищева', 'Ленинградский пр-т, 36 стр. 29', 'САО', 55.790, 37.545, 'tennis', 'mixed', true, true, NULL, NULL),
  ('Измайловский парк', 'Московский пр-т / Народный пр-т, 17', 'ВАО', 55.780, 37.750, 'tennis', 'grass', false, true, NULL, 'Outdoor, relatively affordable'),
  ('ЦДРА', 'Суворовская площадь, 3', 'ЦАО', 55.780, 37.620, 'tennis', 'clay', false, true, NULL, '10 outdoor clay'),
  ('Спорткомплекс Москвич', 'Волгоградский проспект, 42', 'ЮВАО', 55.710, 37.720, 'tennis', 'mixed', true, true, NULL, NULL),
  ('Slice tennis club', 'ул. Верхние Поля, вл. 27А', 'ЮВАО', 55.650, 37.800, 'tennis', NULL, NULL, NULL, '+7 (495) 727-57-43', NULL),
  ('Skorik tennis center', 'Крылатская ул., 2с31', 'ЗАО', 55.755, 37.415, 'tennis', NULL, NULL, NULL, '+7 (980) 197-86-50', NULL),
  ('Newton Arena', '1-й Нагатинский проезд, 10', 'ЮАО', 55.685, 37.625, 'tennis', NULL, NULL, NULL, '+7 (495) 846-63-95', NULL),
  ('Cooltennis', 'разные площадки', NULL, 55.750, 37.620, 'tennis', NULL, NULL, NULL, NULL, 'Multiple locations')
ON CONFLICT DO NOTHING;
