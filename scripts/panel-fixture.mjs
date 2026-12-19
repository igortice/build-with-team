// Generate localized documentation examples in a disposable project.
// No calls to models, catalogs or live application services.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,copyFileSync,rmSync,appendFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {sample} from './team-fixture.mjs';

const scripts = fileURLToPath(new URL('../skills/build-with-team/scripts/',import.meta.url));
export function generateExample(language,output) {
  const root=mkdtempSync(join(tmpdir(),'bwt-example-'));
  const choose=(pt,en)=>language==='pt-BR'?pt:en;
  const draft=sample(language,['claude','codex']);
  draft.project='Mercado Aurora';
  draft.context.stack='TypeScript · Node.js · PostgreSQL';
  draft.context.validation='npm test';
  draft.builder.guidance=[choose('Preserve os pedidos que já foram pagos.','Preserve paid orders.')];
  draft.business.product=choose('Uma loja que recebe pedidos pela web.','An online store that takes web orders.');
  const roles=[
    ['Autor da spec','Spec writer','Define quando um pedido pode ser cobrado.','Defines when an order can be charged.'],
    ['Revisor de código','Code reviewer','Confere a lógica de pagamento.','Checks payment logic.'],
    ['Revisor de testes','Test reviewer','Testa falhas de conexão e novas tentativas.','Tests timeouts and retries.'],
    ['Pagamentos','Payments','Evita cobranças duplicadas.','Prevents duplicate charges.'],
    ['Aceite','Acceptance','Confirma o resultado no checkout.','Verifies the checkout result.'],
  ];
  for (const [i,a] of draft.agents.entries()) {
    const [pt,en,summary,english]=roles[i];
    a.title=choose(pt,en);
    a.summary=choose(summary,english);
    a.sub=choose(['Critérios de aceite','Lógica de pagamento','Cobertura de testes','Cobrança única','Checkout'][i],
      ['Acceptance criteria','Payment logic','Test coverage','Single charge','Checkout'][i]);
    a.focus=[choose(['Regras de cobrança','Identidade do pedido','Falhas de conexão','Reenvio de pagamentos','Recibo do pedido'][i],
      ['Billing rules','Order identity','Connection failures','Payment retries','Order receipt'][i])];
    if(a.type==='lens') a.when=choose('a mudança afeta a cobrança.','the change affects billing.');
    if(a.type==='acceptance') a.usage=[choose('Onde: `npm test`','Where: `npm test`')];
    if(a.voice) a.voice=['I define when an order can be charged.','I check the payment logic.','I test timeouts and retries.','I check for duplicate charges.','I verify the checkout result.'][i];
  }
  const run=(cmd,args,env=process.env)=>execFileSync(cmd,args,{cwd:root,env,encoding:'utf8',stdio:'pipe'});
  const cli=(...args)=>JSON.parse(run(process.execPath,[join(scripts,'codex.mjs'),...args]));
  const rule=choose('Repetir um pedido após uma falha de conexão gera uma única cobrança.','Retrying an order after a timeout produces a single charge.');
  try {
    mkdirSync(output,{recursive:true});
    run('git',['init','-q']);
    for (const mode of ['setup','update','retro']) {
      const {dir}=cli('prepare',mode);
      try {
        const step=(name,data=draft)=>{
          writeFileSync(join(dir,'draft.json'),JSON.stringify(data));
          run(process.execPath,[join(scripts,'step.mjs'),name,'--skill',mode],{...process.env,BWT_OUTPUT:dir});
        };
        if(mode==='setup') {
          const start={schema_version:2,project:draft.project,language,agents:[]};
          step('open',start); step('read',start); step('overview',{...start,overview:draft.context});
          step('business',{...start,business:draft.business});
          step('proposal',{...draft,agents:draft.agents.map(a=>({...a,proposal:a.summary}))});
          for(const id of ['tools','lenses','models','builder','validate','stop','allowlist']) step(id);
        } else if(mode==='update') {
          step('open'); step('check'); step('current');
          draft.builder.guidance.push(choose('Preserve o identificador do pagamento nas retentativas.','Keep the payment identifier across retries.'));
        } else {
          step('open');
          draft.period=choose('Últimas duas entregas','Last two deliveries');
          step('read');
          draft.facts={loop:choose('Duas falhas após uma retentativa.','Two failures after a retry.'),git:'src/order.ts',session:choose('Sem dados adicionais.','No additional data.')};
          step('facts');
          draft.proposals=[{agent:'test-reviewer',text:choose('Testar a segunda tentativa.','Test the second attempt.'),evidence:'src/order.ts · #18, #24',
            story:[choose('O cliente perdeu a conexão.','The customer lost the connection.'),choose('A loja cobrou o pedido duas vezes.','The store charged the order twice.')],
            change:{add:rule},improvement:choose('Detectar a cobrança duplicada antes da entrega.','Catch duplicate charges before release.'),effect:rule}];
          step('proposals'); draft.chosen=[1]; step('choose');
          draft.agents[2].rules.push(rule+' (src/order.ts)');
        }
        step('draft');
        cli('stage',dir);
        if(mode==='retro') appendFileSync(join(dir,'package/.agents/team/history.md'),'## Retro 2026-12-01 12:00\n- '+rule+'\n');
        cli('check',dir); cli('install',dir,'--approved'); cli('verify',dir);
        step('saved');
        copyFileSync(join(dir,mode+'.html'),join(output,mode+'.html'));
      } finally {rmSync(dir,{recursive:true,force:true});}
    }
    copyFileSync(join(root,'.agents/team/team.html'),join(output,'team.html'));
  } finally {rmSync(root,{recursive:true,force:true});}
}
