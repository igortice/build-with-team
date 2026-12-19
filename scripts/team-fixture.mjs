// Fictional store shared by local and native client checks.
export function sample(language,tools) {
  const models = Object.fromEntries(tools.map(t=>[t,t==='claude'?'sonnet/high':'gpt-6.2-sol/max']));
  const pt = language.startsWith('pt');
  const title = pt?'Revisor de código':'Code reviewer';
  const summary = pt?'Confere pedidos.':'Checks orders.';
  const focus = pt?'Uma cobrança por pedido':'One payment per order';
  const draft = {
    schema_version:2,language,project:'Shop',tools,
    context:{stack:'Node',critical:focus,validation:'npm test'},
    business:{product:'Shop',rules:[focus],out_of_scope:[]},
    builder:{base:'main',models,required:false,validate:['npm test'],allowlist:false,
      always_stop:['CI'],guidance:[focus]},
    agents:['spec-writer','code-reviewer','test-reviewer','lens-payments','acceptance'].map((id,i)=>({
      id,type:['writer','reviewer','reviewer','lens','acceptance'][i],
      models,title:(pt?['Escritor',title,'Testes','Pagamentos','Aceite']:['Writer',title,'Tests','Payments','Acceptance'])[i],
      sub:summary,summary,focus:[focus],rules:[focus+' (src/order.ts)'],skills:[],response:'VERDICT',
      ...(i===3?{paths:['src/order.ts'],checks:[focus],when:focus}:{}),
      ...(!['pt','pt-BR','pt_BR'].includes(language)?{voice:summary}:{}),
      ...(i===4?{method:'command',usage:[pt?'Onde: `npm test`':'Where: `npm test`']}:{}),
    })),
  };
  return draft;
}
