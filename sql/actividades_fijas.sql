-- Doc 24, C2 · Agrupar las actividades del control de tiempo en 10 fijas + Personal (decidido por Javi el 05/12/2026).
update registros set categoria = case lower(trim(categoria))
  when 'captación de clientes' then 'Captación y prospección' when 'prospección' then 'Captación y prospección' when 'estudio de mercado' then 'Captación y prospección' when 'llamadas y seguimiento de clientes' then 'Captación y prospección'
  when 'correos y propuestas' then 'Correos, propuestas y pedidos' when 'mail pedido' then 'Correos, propuestas y pedidos' when 'dossier y material comercial' then 'Correos, propuestas y pedidos'
  when 'reclamación' then 'Atención al cliente e incidencias' when 'documento reclamar facturas' then 'Administración y facturación'
  when 'coordinación con socios' then 'Coordinación con socios y proveedores' when 'coordinación con la agencia' then 'Coordinación con socios y proveedores'
  when 'redes sociales' then 'Marketing y redes sociales' when 'web y sistemas' then 'Web, CRM y sistemas' when 'crm y agenda' then 'Web, CRM y sistemas' when 'pedido y mejorar web' then 'Web, CRM y sistemas' when 'área 4. gestor de grabación inteligente' then 'Web, CRM y sistemas'
  when 'organización' then 'Organización y planificación' when 'organización de discos duro' then 'Organización y planificación'
  when 'descanso' then 'Personal' when 'asuntos personales' then 'Personal' when 'preparar pruebas para denuncia' then 'Personal'
  else categoria end
where categoria is not null;
