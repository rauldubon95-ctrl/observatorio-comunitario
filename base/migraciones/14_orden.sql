-- Los dos datos de carencias quedan juntos, antes que la electricidad.
update privado.indicadores set orden = 298 where codigo = 'carencias';
update privado.indicadores set orden = 299 where codigo = 'carencias_varias';
