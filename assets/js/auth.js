import{session,api,message}from'./api.js';
export async function initAuth(){
  const form=document.querySelector('[data-auth-form]');
  const notice=document.querySelector('[data-form-message]');
  const state=await session();
  if(state.user){location.replace(state.user.role==='admin'?'/pages/admin.html':'/pages/mi-cuenta.html');return;}
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const button=form.querySelector('[type=submit]');button.disabled=true;
    message(notice,'Comprobando tus datos…');
    try{
      const payload=Object.fromEntries(new FormData(form));
      const response=await api('/api/auth/'+form.dataset.authForm,{method:'POST',body:payload});
      const next=new URLSearchParams(location.search).get('next');
      const allowed=['/pages/reservar.html','/pages/libro-reclamaciones.html','/pages/mi-cuenta.html'];
      form.reset();
      location.assign(response.user.role==='admin'?'/pages/admin.html':allowed.includes(next)?next:'/pages/mi-cuenta.html');
    }catch(error){message(notice,error.message,true);button.disabled=false;}
  });
}
