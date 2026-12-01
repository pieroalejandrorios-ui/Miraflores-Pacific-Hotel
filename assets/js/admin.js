import{api,requireUser,el,message,badge,dateLabel,roomLabel}from'./api.js';
export async function initAdmin(){
  const state=await requireUser('admin');if(!state)return;
  document.querySelector('[data-admin-name]').textContent=state.user.username;
  const notice=document.querySelector('[data-admin-message]');
  const reservationsBody=document.querySelector('[data-admin-reservations]');
  const complaintsList=document.querySelector('[data-admin-complaints]');
  const search=document.querySelector('[data-admin-filter]');
  let allReservations=[],allComplaints=[];
  function updateStats(){
    document.querySelector('[data-stat-pending]').textContent=allReservations.filter(r=>r.status==='pendiente').length;
    document.querySelector('[data-stat-confirmed]').textContent=allReservations.filter(r=>r.status==='confirmada').length;
    document.querySelector('[data-stat-rooms]').textContent=allReservations.filter(r=>['pendiente','confirmada'].includes(r.status)&&r.check_out>state.today).reduce((n,r)=>n+r.quantity,0);
    document.querySelector('[data-stat-complaints]').textContent=allComplaints.filter(c=>c.status!=='atendido').length;
    document.querySelector('[data-reservations-total]').textContent=allReservations.length;
  }
  function renderReservations(){
    const query=search.elements.q.value.trim().toLowerCase(),status=search.elements.status.value;
    const rows=allReservations.filter(r=>(!status||r.status===status)&&(!query||(r.id+' '+r.username+' '+r.email).toLowerCase().includes(query)));
    reservationsBody.replaceChildren();
    if(!rows.length)reservationsBody.append(el('tr',{},[el('td',{colspan:'6',class:'empty-state',text:'No hay reservas que coincidan con esta vista.'})]));
    for(const reservation of rows){
      const row=el('tr');
      row.append(el('td',{},[el('strong',{text:reservation.username}),el('small',{class:'table-secondary',text:reservation.email})]),el('td',{},[el('strong',{text:roomLabel(reservation.items)}),el('small',{class:'table-secondary record-code',text:reservation.id})]),el('td',{text:dateLabel(reservation.check_in)}),el('td',{text:dateLabel(reservation.check_out)}),el('td',{},[badge(reservation.status)]));
      const actions=el('td');
      const options=reservation.status==='pendiente'?['confirmada','cancelada']:reservation.status==='confirmada'?['finalizada','cancelada']:[];
      if(options.length){
        const form=el('form',{class:'table-action'}),select=el('select',{'aria-label':'Nuevo estado de '+reservation.id});
        select.append(el('option',{value:'',text:'Elegir acción'}));
        options.forEach(status=>select.append(el('option',{value:status,text:status==='confirmada'?'Confirmar':status==='finalizada'?'Finalizar':'Cancelar'})));
        const button=el('button',{class:'button button-small',type:'submit',text:'Aplicar'});
        form.append(select,button);form.addEventListener('submit',async event=>{
          event.preventDefault();if(!select.value)return;button.disabled=true;
          try{await api('/api/admin/reservations/'+reservation.id,{method:'PATCH',body:{status:select.value}});message(notice,'Estado de reserva actualizado.');await load();}
          catch(error){message(notice,error.message,true);button.disabled=false;}
        });actions.append(form);
      }else actions.append(el('span',{class:'muted',text:'Sin acciones pendientes'}));
      row.append(actions);reservationsBody.append(row);
    }
  }
  function renderComplaints(){
    complaintsList.replaceChildren();
    if(!allComplaints.length)complaintsList.append(el('p',{class:'empty-state',text:'Aún no hay reclamos registrados.'}));
    for(const claim of allComplaints){
      const details=el('details',{class:'admin-claim'});
      details.append(el('summary',{},[el('span',{text:claim.type+' · '+claim.username}),badge(claim.status)]));
      const body=el('div',{class:'claim-detail'},[el('p',{class:'record-code',text:claim.id})]);
      for(const [label,value]of [['Fecha',claim.payload.fecha],['Consumidor',claim.payload.nombres],['Documento',claim.payload.numeroDocumento],['Correo',claim.payload.email],['Servicio',claim.payload.servicioContratado],['Descripción',claim.payload.detalle],['Pedido',claim.payload.pedido]])body.append(el('p',{},[el('strong',{text:label+': '}),el('span',{text:value})]));
      if(claim.status!=='atendido'){
        const form=el('form',{class:'claim-response'}),label=el('label',{for:'response-'+claim.id,text:'Respuesta del hotel'}),response=el('textarea',{id:'response-'+claim.id,rows:'3',maxlength:'3000'}),select=el('select',{'aria-label':'Estado del reclamo '+claim.id});
        response.value=claim.response;
        if(claim.status==='recibido')select.append(el('option',{value:'en_revision',text:'En revisión'}));
        select.append(el('option',{value:'atendido',text:'Atendido'}));
        const submit=el('button',{type:'submit',class:'button',text:'Guardar respuesta'});
        form.append(label,response,select,submit);
        form.addEventListener('submit',async event=>{
          event.preventDefault();if(select.value==='atendido'&&!response.value.trim()){response.required=true;response.reportValidity();return;}
          submit.disabled=true;
          try{await api('/api/admin/complaints/'+claim.id,{method:'PATCH',body:{status:select.value,response:response.value}});message(notice,'Reclamo actualizado.');await load();}
          catch(error){message(notice,error.message,true);submit.disabled=false;}
        });body.append(form);
      }else body.append(el('p',{class:'notice',text:'Respuesta: '+claim.response}));
      details.append(body);complaintsList.append(details);
    }
  }
  async function load(){
    const [reservations,complaints]=await Promise.all([api('/api/admin/reservations'),api('/api/admin/complaints')]);
    allReservations=reservations.reservations;allComplaints=complaints.complaints;
    updateStats();renderReservations();renderComplaints();
  }
  search.addEventListener('submit',event=>{event.preventDefault();renderReservations();});
  search.elements.status.addEventListener('change',renderReservations);
  document.querySelector('[data-refresh]').addEventListener('click',()=>load().then(()=>message(notice,'Información actualizada.')).catch(error=>message(notice,error.message,true)));
  await load();
}
