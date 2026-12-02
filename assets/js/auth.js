import{session,api,message}from'./api.js';
import{authDestination}from'./auth-destination.js';
export async function initAuth(){
  const form=document.querySelector('[data-auth-form]');
  const notice=document.querySelector('[data-form-message]');
  const next=new URLSearchParams(location.search).get('next');
  const destination=authDestination(next);
  for(const link of document.querySelectorAll('.auth-switch a')){
    if(next)link.href=link.getAttribute('href')+'?next='+encodeURIComponent(destination);
  }
  const state=await session();
  if(state.user){location.replace(state.user.role==='admin'?'/pages/admin.html':destination);return;}
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const button=form.querySelector('[type=submit]');button.disabled=true;
    message(notice,'Comprobando tus datos…');
    try{
      const payload=Object.fromEntries(new FormData(form));
      const response=await api('/api/auth/'+form.dataset.authForm,{method:'POST',body:payload});
      form.reset();
      location.assign(response.user.role==='admin'?'/pages/admin.html':destination);
    }catch(error){message(notice,error.message,true);button.disabled=false;}
  });
}
