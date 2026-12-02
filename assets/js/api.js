let current;
let loading;
export async function session(force=false) {
  if(force){current=undefined;loading=undefined;}
  if(current)return current;
  if(!loading)loading=fetch('/api/session',{credentials:'same-origin',cache:'no-store'}).then(async response=>{
    if(!response.ok)throw new Error('No se pudo comprobar tu sesión.');
    const data=await response.json();
    if(!data.csrfToken)throw new Error('Inicia el sitio con npm start para utilizar las cuentas.');
    return current=data;
  }).catch(error=>{loading=undefined;throw error;});
  return loading;
}
export async function api(url,options={}) {
  const method=options.method||'GET';
  const headers={};
  if(method!=='GET'){
    headers['Content-Type']='application/json';
    headers['X-CSRF-Token']=(await session()).csrfToken;
  }
  const response=await fetch(url,{method,headers,credentials:'same-origin',cache:'no-store',...(options.body?{body:JSON.stringify(options.body)}:{})});
  const data=await response.json().catch(()=>({error:'No se pudo conectar con el servidor.'}));
  if(!response.ok){const error=new Error(data.error||'No se pudo completar la operación.');error.status=response.status;throw error;}
  if(data.csrfToken){current={...current,...data};loading=Promise.resolve(current);}
  return data;
}
export function el(tag,attributes={},children=[]) {
  const node=document.createElement(tag);
  for(const [key,value]of Object.entries(attributes)){
    if(key==='class')node.className=value;
    else if(key==='text')node.textContent=value;
    else node.setAttribute(key,value);
  }
  for(const child of children)node.append(typeof child==='string'?document.createTextNode(child):child);
  return node;
}
export function message(node,text,error=false){node.hidden=!text;node.textContent=text;node.classList.toggle('is-error',error);node.setAttribute('role',error?'alert':'status');}
export const statusLabels={pendiente:'Pendiente',confirmada:'Confirmada',cancelada:'Cancelada',finalizada:'Finalizada',recibido:'Recibido',en_revision:'En revisión',atendido:'Atendido'};
export const roomNames={'matrimonial-170':'Habitación simple','matrimonial-200':'Habitación matrimonial','cuadruple-280':'Habitación cuádruple'};
export const badge=status=>el('span',{class:'status-badge status-'+status,text:statusLabels[status]||status});
export const dateLabel=value=>value.split('-').reverse().join('/');
export const roomLabel=items=>items.map(item=>`${item.quantity} × ${roomNames[item.roomType]}`).join(', ');
export async function requireUser(role){
  const state=await session();
  if(!state.user){location.assign('/pages/login.html?next='+encodeURIComponent(location.pathname));return null;}
  if(state.user.role!==role){location.assign(state.user.role==='admin'?'/pages/admin.html':'/pages/mi-cuenta.html');return null;}
  return state;
}
