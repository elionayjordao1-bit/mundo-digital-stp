/* =========================================================================
   FASE 6.24.9.3.2 — TRANSFERÊNCIAS POR CONFIRMAR (painel do ADMIN)
   - Só ADMIN vê e usa. Não altera nada das vendas existentes.
   - Lê transferencias_pendentes (estado PENDENTE), criadas pela GERENTE em
     Substituição Operacional ao vender por transferência.
   - CONFIRMAR: numa só transação cria a entrada operacional + o movimento de
     Tesouraria, credita o Banco STP e marca CONFIRMADA.
   - REJEITAR: marca REJEITADA com motivo (a venda é anulada pelo estorno existente).
   - Reversão: remover a linha <script src="transferencias-pendentes-..."> do index.html.
   ========================================================================= */
(function(){
  "use strict";
  var unsub=null, lista=[], ocupado=false;

  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function fmt(v){return (Number(v)||0).toLocaleString("pt-PT")+" Db";}
  function dt(v){try{var x=(v&&v.toDate)?v.toDate():new Date(v);return isNaN(x.getTime())?"":x.toLocaleString("pt-PT");}catch(e){return "";}}
  function ehAdmin(){return typeof usuarioRole!=="undefined" && usuarioRole==="admin" && typeof auth!=="undefined" && !!auth.currentUser;}

  function grupos(){
    var m={}, ordem=[];
    lista.forEach(function(p){
      var k=p.vendaId||p.id;
      if(!m[k]){m[k]={chave:k,linhas:[],total:0,fatura:p.faturaNumero||"",cliente:p.cliente||"",vendedor:p.nomeUsuario||p.usuario||"",data:p.dataVenda||p.criadoEm};ordem.push(k);}
      m[k].linhas.push(p); m[k].total+=Number(p.valor)||0;
    });
    return ordem.map(function(k){return m[k];}).sort(function(a,b){
      var da=(a.data&&a.data.toMillis)?a.data.toMillis():0, db_=(b.data&&b.data.toMillis)?b.data.toMillis():0; return da-db_;
    });
  }

  function botao(){
    var b=document.getElementById("mdTpBtn");
    var n=ehAdmin()?grupos().length:0;
    if(!n){ if(b) b.remove(); var m0=document.getElementById("mdTpModal"); if(m0) m0.remove(); return; }
    if(!b){
      b=document.createElement("button"); b.id="mdTpBtn"; b.type="button";
      b.style.cssText="position:fixed;left:12px;bottom:84px;z-index:9998;background:#b45309;color:#fff;border:0;border-radius:24px;padding:10px 14px;font-size:14px;font-weight:700;box-shadow:0 2px 10px rgba(0,0,0,.35);cursor:pointer";
      b.onclick=abrir; document.body.appendChild(b);
    }
    b.textContent="🏦 Transferências por confirmar ("+n+")";
    if(document.getElementById("mdTpModal")) abrir();
  }

  function abrir(){
    var g=grupos(), m=document.getElementById("mdTpModal");
    if(!m){
      m=document.createElement("div"); m.id="mdTpModal";
      m.style.cssText="position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px";
      m.addEventListener("click",function(ev){
        var t=ev.target;
        if(t===m||t.getAttribute("data-fechar")){m.remove();return;}
        var a=t.getAttribute("data-acao"), k=t.getAttribute("data-k");
        if(a==="ok") confirmar(k); else if(a==="no") rejeitar(k);
      });
      document.body.appendChild(m);
    }
    var h='<div style="background:#fff;color:#111;border-radius:12px;max-width:640px;width:100%;max-height:88vh;overflow:auto;padding:16px">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b style="font-size:17px">🏦 Transferências por confirmar</b><button data-fechar="1" style="border:0;background:#eee;border-radius:8px;padding:6px 12px;font-size:15px">Fechar</button></div>'
      +'<div style="font-size:12px;color:#555;margin-bottom:10px">Confira o extrato do banco. Só ao confirmar o Banco STP é creditado. Se rejeitar, anule depois a venda pelo estorno.</div>';
    if(!g.length) h+='<div style="padding:16px;text-align:center;color:#555">Nada por confirmar.</div>';
    g.forEach(function(x){
      h+='<div style="border:1px solid #ddd;border-radius:10px;padding:10px;margin-bottom:10px">'
        +'<div style="font-weight:700">'+(x.fatura?esc(x.fatura)+" · ":"")+esc(x.cliente||"Consumidor Final")+' — '+fmt(x.total)+'</div>'
        +'<div style="font-size:12px;color:#555">Vendedor(a): '+esc(x.vendedor)+' · '+esc(dt(x.data))+'</div>';
      x.linhas.forEach(function(l){h+='<div style="font-size:13px;margin-top:3px">• '+esc(l.produto)+' — '+fmt(l.valor)+'</div>';});
      h+='<div style="display:flex;gap:8px;margin-top:10px">'
        +'<button data-acao="ok" data-k="'+esc(x.chave)+'" style="flex:1;background:#15803d;color:#fff;border:0;border-radius:8px;padding:10px;font-weight:700">✔ Confirmar</button>'
        +'<button data-acao="no" data-k="'+esc(x.chave)+'" style="flex:1;background:#b91c1c;color:#fff;border:0;border-radius:8px;padding:10px;font-weight:700">✖ Rejeitar</button></div></div>';
    });
    m.innerHTML=h+'</div>';
  }

  function achar(k){return grupos().filter(function(x){return x.chave===k;})[0];}

  async function confirmar(k){
    if(ocupado) return; var g=achar(k); if(!g||!ehAdmin()) return;
    if(!confirm("Confirmar que recebeu "+fmt(g.total)+" no Banco STP"+(g.fatura?" ("+g.fatura+")":"")+"?\nO Banco STP será creditado agora.")) return;
    ocupado=true;
    try{
      var u=auth.currentUser;
      await db.runTransaction(async function(tx){
        var saldoRef=db.collection("tesouraria_saldos").doc("banco_stp");
        var saldoDoc=await tx.get(saldoRef);
        if(!saldoDoc.exists) throw new Error("A conta Banco STP / DobraPay não está inicializada na Tesouraria.");
        var itens=[];
        for(var i=0;i<g.linhas.length;i++){
          var id=g.linhas[i].id;
          var r={id:id,pend:db.collection("transferencias_pendentes").doc(id),mov:db.collection("movimentacoes").doc("venda_transf_"+id),tes:db.collection("tesouraria_movimentos").doc("venda_transf_"+id)};
          var ps=await tx.get(r.pend), ms=await tx.get(r.mov), ts=await tx.get(r.tes);
          if(!ps.exists||ps.data().estado!=="PENDENTE") throw new Error("Esta transferência já foi decidida. Atualize a lista.");
          if(ms.exists||ts.exists) throw new Error("Já existe registo de Tesouraria para uma linha desta venda. Nada foi creditado; reveja manualmente.");
          r.p=ps.data(); itens.push(r);
        }
        var credito=0, agora=firebase.firestore.FieldValue.serverTimestamp();
        itens.forEach(function(r){
          var p=r.p, v=Number(p.valor)||0; credito+=v;
          var extra={}; if(p.vendaId) extra.vendaId=p.vendaId; if(p.faturaNumero) extra.faturaNumero=p.faturaNumero;
          tx.set(r.mov,Object.assign({
            produto:"Recebimento por transferência — Venda "+(p.produto||""),
            tipo:"transferencia_entrada", quantidade:1, valor:v,
            formaPagamento:"Transferencia - Venda (não físico)", cliente:p.cliente||"",
            usuario:p.usuario||"", nomeUsuario:p.nomeUsuario||"Funcionário",
            uid:p.uid, role:p.role||"gerente", data:p.dataVenda||agora, caixaId:p.caixaId||null,
            origem:"venda_transferencia", vendaMovimentoId:r.id,
            tesourariaMovimentoId:r.tes.id, impactoReceita:false,
            confirmadoPorUid:u.uid, confirmadoPorUsuario:u.email||""
          },extra));
          tx.set(r.tes,Object.assign({
            tipo:"recebimento_venda_transferencia", origem:"cliente_externo", destino:"banco_stp",
            moedaOrigem:"STN", moedaDestino:"STN", valorOrigem:0, valorDestino:v,
            taxaReferencia:null, taxaAplicada:null, margemDb:0,
            observacao:"Venda "+(p.produto||"")+" — "+(p.cliente||"")+(p.faturaNumero?" — "+p.faturaNumero:"")+" (confirmada pelo ADMIN)",
            vendaMovimentoId:r.id, movimentoCaixaId:r.mov.id,
            usuario:p.usuario||"", nomeUsuario:p.nomeUsuario||"Funcionário",
            uid:p.uid, role:p.role||"gerente", data:p.dataVenda||agora,
            confirmadoPorUid:u.uid, confirmadoPorUsuario:u.email||""
          },extra));
          tx.update(r.pend,{estado:"CONFIRMADA",decididoEm:agora,decididoPorUid:u.uid,decididoPorUsuario:u.email||"",tesourariaMovimentoId:r.tes.id});
        });
        tx.update(saldoRef,{
          saldo:(Number(saldoDoc.data().saldo)||0)+credito, moeda:"STN", atualizadoEm:agora,
          atualizadoPorUid:u.uid, atualizadoPorUsuario:u.email||"",
          origemCalculo:"ledger_tesouraria", ultimaOperacao:"recebimento_venda_transferencia",
          ultimaVendaId:itens[0].id
        });
      });
      alert("Transferência confirmada. Banco STP creditado.");
    }catch(e){ alert("Não foi possível confirmar: "+(e.message||e)+"\nNada foi alterado."); }
    finally{ ocupado=false; }
  }

  async function rejeitar(k){
    if(ocupado) return; var g=achar(k); if(!g||!ehAdmin()) return;
    var motivo=prompt("Motivo da rejeição (obrigatório). O Banco STP NÃO será creditado:","Transferência não recebida");
    if(motivo===null) return; motivo=String(motivo).trim();
    if(!motivo){alert("Indique o motivo.");return;}
    ocupado=true;
    try{
      var u=auth.currentUser;
      await db.runTransaction(async function(tx){
        var refs=g.linhas.map(function(l){return db.collection("transferencias_pendentes").doc(l.id);});
        var snaps=[]; for(var i=0;i<refs.length;i++){ snaps.push(await tx.get(refs[i])); }
        snaps.forEach(function(s){ if(!s.exists||s.data().estado!=="PENDENTE") throw new Error("Esta transferência já foi decidida. Atualize a lista."); });
        var agora=firebase.firestore.FieldValue.serverTimestamp();
        refs.forEach(function(r){ tx.update(r,{estado:"REJEITADA",decididoEm:agora,decididoPorUid:u.uid,decididoPorUsuario:u.email||"",motivoRejeicao:motivo}); });
      });
      alert("Transferência rejeitada. Anule a venda pelo estorno existente.");
    }catch(e){ alert("Não foi possível rejeitar: "+(e.message||e)+"\nNada foi alterado."); }
    finally{ ocupado=false; }
  }

  setInterval(function(){
    try{
      if(ehAdmin() && !unsub && navigator.onLine){
        unsub=db.collection("transferencias_pendentes").where("estado","==","PENDENTE").onSnapshot(function(s){
          lista=s.docs.map(function(d){return Object.assign({id:d.id},d.data());}); botao();
        },function(e){ console.warn("6.24.9.3.2 transferencias_pendentes:",e&&e.message); if(unsub){unsub=null;} });
      } else if(!ehAdmin() && unsub){ unsub(); unsub=null; lista=[]; botao(); }
    }catch(e){ console.warn("6.24.9.3.2:",e); }
  },3000);
})();
