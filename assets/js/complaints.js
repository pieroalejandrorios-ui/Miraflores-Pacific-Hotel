import{session,api,el,message}from'./api.js';
export async function initComplaints(){
  const state=await session(),form=document.getElementById('formLibroReclamaciones'),notice=document.querySelector('[data-claim-message]');
  if(!state.user){
    form.hidden=true;notice.hidden=false;notice.replaceChildren(el('p',{text:'Inicia sesión o crea una cuenta para registrar tu reclamo y consultar su respuesta.'}),el('a',{class:'button',href:'/index.html?acceso=login','data-auth-open':'login',text:'Iniciar sesión'}),el('a',{class:'text-link',href:'/index.html?acceso=register','data-auth-open':'register',text:'Crear cuenta'}));return;
  }
  if(state.user.role!=='usuario'){form.hidden=true;message(notice,'Revisa los reclamos recibidos desde el panel administrativo.');return;}
  form.elements.fecha.value=state.today;form.elements.fecha.max=state.today;
  form.elements.email.value=state.user.email;
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!form.reportValidity())return;
    const button=form.querySelector('[type=submit]');button.disabled=true;
    try{
      const input=Object.fromEntries(new FormData(form));input.declaracion=form.elements.declaracion.checked;
      const result=await api('/api/complaints',{method:'POST',body:input});
      form.reset();form.elements.fecha.value=state.today;form.elements.email.value=state.user.email;
      message(notice,'Reclamo registrado. Tu código es '+result.complaint.id+'. Puedes consultar el estado y la respuesta en Mi cuenta.');
      notice.scrollIntoView({block:'center'});
    }catch(error){message(notice,error.message,true);}finally{button.disabled=false;}
  });
}
