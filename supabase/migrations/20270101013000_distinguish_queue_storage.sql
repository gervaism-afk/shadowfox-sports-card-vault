alter table vault_internal.incidents
  drop constraint incidents_code_check,
  add constraint incidents_code_check check(code in
    ('browser','collection','overview','queue','upload','photo','server','backup','catalog','identify','pricing','test'));
