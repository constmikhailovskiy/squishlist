-- Ціна в цілих гривнях; NULL — ціни немає. Читається один раз, коли річ додають.
ALTER TABLE items ADD COLUMN price_uah INTEGER;
