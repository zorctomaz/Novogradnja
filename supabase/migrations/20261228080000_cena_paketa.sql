-- Cena paketa: 29,99 € -> 39,99 €. Že ustvarjena naročila obdržijo svoj znesek (narocila.znesek_centi).
update public.izdelki set cena_centi = 3999 where id = 'paket';
