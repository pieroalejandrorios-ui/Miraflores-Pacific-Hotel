import{api,session,requireUser,el,message,badge,dateLabel,roomLabel}from'./api.js';
export async function initBooking(){
  const form=document.querySelector('[data-booking-form]'),notice=document.querySelector('[data-form-message]');
  const access=document.querySelector('[data-booking-access]');
  const next=encodeURIComponent(location.pathname+location.search);
  access.querySelector('[data-booking-login]').href='/pages/login.html?next='+next;
  access.querySelector('[data-booking-register]').href='/pages/registro.html?next='+next;
  const state=await session();
  if(!state.user){
    document.querySelector('[data-room-limit]').textContent='Inicia sesión o crea tu cuenta para solicitar hasta dos habitaciones.';
    return;
  }
  if(state.user.role!=='usuario'){
    access.querySelector('p').textContent='Las reservas se solicitan desde una cuenta de huésped.';
    document.querySelector('[data-room-limit]').textContent='Estás usando una cuenta administrativa.';
    return;
  }
  access.hidden=true;
  for(const fieldset of form.querySelectorAll('fieldset'))fieldset.disabled=false;
  const arrival=form.elements.checkIn,departure=form.elements.checkOut;
  arrival.min=state.today;departure.min=state.today;
  arrival.addEventListener('change',()=>{departure.min=arrival.value;if(departure.value<=arrival.value)departure.value='';});
  const data=await api('/api/reservations');
  const available=2-data.activeQuantity;
  document.querySelector('[data-room-limit]').textContent=`Tienes ${data.activeQuantity} de 2 habitaciones activas. Puedes solicitar ${available} más.`;
  const selectors=[...form.querySelectorAll('[data-room-type]')];
  const requestedType=new URLSearchParams(location.search).get('tipo');
  const requested=selectors.find(select=>select.dataset.roomType===requestedType);
  if(requested&&available>0)requested.value='1';
  const update=()=>{
    const total=selectors.reduce((sum,select)=>sum+Number(select.value),0);
    document.querySelector('[data-room-count]').textContent=`${total} ${total===1?'habitación seleccionada':'habitaciones seleccionadas'}`;
    form.querySelector('[type=submit]').disabled=total<1||total>available;
    message(notice,total>available?'Tu selección supera el máximo disponible de 2 habitaciones activas.':'',total>available);
  };
  selectors.forEach(select=>select.addEventListener('change',update));update();
  if(!available)message(notice,'Ya tienes 2 habitaciones activas. Puedes revisar o cancelar tus reservas desde Mi cuenta.');
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!form.reportValidity())return;
    const button=form.querySelector('[type=submit]');button.disabled=true;
    try{
      const items=selectors.filter(s=>Number(s.value)>0).map(s=>({roomType:s.dataset.roomType,quantity:Number(s.value)}));
      const data=await api('/api/reservations',{method:'POST',body:{checkIn:arrival.value,checkOut:departure.value,items}});
      location.assign('/pages/mi-cuenta.html?reserva='+encodeURIComponent(data.reservation.id));
    }catch(error){message(notice,error.message,true);button.disabled=false;}
  });
}
export async function initAccount(){
  const state=await requireUser('usuario');if(!state)return;
  document.querySelector('[data-username]').textContent=state.user.username;
  const notice=document.querySelector('[data-account-message]');
  if(new URLSearchParams(location.search).has('reserva'))message(notice,'Tu solicitud de reserva se registró correctamente. El hotel revisará su disponibilidad.');
  async function load(){
    const [data,claims]=await Promise.all([api('/api/reservations'),api('/api/complaints')]);
    document.querySelector('[data-active-count]').textContent=`${data.activeQuantity} / 2`;
    const list=document.querySelector('[data-reservation-list]');list.replaceChildren();
    if(!data.reservations.length)list.append(el('p',{class:'empty-state',text:'Todavía no tienes reservas. Elige tus fechas y hasta dos habitaciones para empezar.'}));
    for(const reservation of data.reservations){
      const card=el('article',{class:'reservation-card'});
      card.append(el('div',{class:'record-heading'},[el('h3',{text:reservation.id}),badge(reservation.status)]),el('p',{text:roomLabel(reservation.items)}),el('p',{class:'muted',text:`Llegada: ${dateLabel(reservation.check_in)} · Salida: ${dateLabel(reservation.check_out)}`}));
      if(['pendiente','confirmada'].includes(reservation.status)){
        const cancel=el('button',{type:'button',class:'button button-outline',text:'Cancelar reserva'});
        cancel.addEventListener('click',async()=>{
          if(!confirm('¿Quieres cancelar esta reserva?'))return;
          cancel.disabled=true;
          try{await api('/api/reservations/'+reservation.id+'/cancel',{method:'POST'});message(notice,'Reserva cancelada.');await load();}
          catch(error){message(notice,error.message,true);cancel.disabled=false;}
        });card.append(cancel);
      }
      list.append(card);
    }
    const claimList=document.querySelector('[data-account-claims]');claimList.replaceChildren();
    if(!claims.complaints.length)claimList.append(el('p',{class:'empty-state',text:'No tienes reclamos registrados.'}));
    for(const claim of claims.complaints){
      const card=el('article',{class:'reservation-card'},[el('div',{class:'record-heading'},[el('h3',{text:claim.id}),badge(claim.status)]),el('p',{text:claim.type+': '+claim.payload.detalle}),el('p',{class:'muted',text:'Tu pedido: '+claim.payload.pedido})]);
      if(claim.response)card.append(el('p',{class:'notice',text:'Respuesta del hotel: '+claim.response}));
      claimList.append(card);
    }
  }
  await load();
}
