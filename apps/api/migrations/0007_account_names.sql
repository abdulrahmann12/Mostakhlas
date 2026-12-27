-- English names for the two accounts the system starts with. Renaming one clears it (see 0003), so it never names something else.
UPDATE accounts SET name_en = 'Bank' WHERE code = '1100' AND name = 'البنك';
UPDATE accounts SET name_en = 'Cash box' WHERE code = '1110' AND name = 'الخزنة';
