/* =========================================================================
   FASE 6.24.9.3.3 — TRANSFERÊNCIAS POR CONFIRMAR, CONSOLIDADAS
   - Substitui o botão flutuante da 6.24.9.3.2.
   - ADMIN: cartão "🏦 Transferências" em Tesouraria (Por confirmar / Confirmadas /
     Rejeitadas, filtros) + bolinha no botão Tesouraria + aviso ao entrar.
   - GERENTE (substituição), VENDA1, VENDA2: cartão "As minhas transferências" no Caixa
     e aviso (sem bloquear) no fecho de turno.
   - CONFIRMAR: uma só transação (movimento de Tesouraria + entrada operacional +
     crédito no Banco STP + estado CONFIRMADA). REJEITAR: motivo obrigatório, sem crédito.
   - Reversão: remover a linha <script src="transferencias-6.24.9.3.3..."> do index.html.
   ========================================================================= */
(function(){
  "use strict";
  var unsub=null, unsubUid=null, lista=[], ocupado=false, avisado=false;
  var filtro={estado:"PENDENTE",vend:"",de:"",ate:""};

  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function fmt(v){return (Number(v)||0).toLocaleString("pt-PT")+" Db";}
  function ms(v){try{return (v&&v.toMillis)?v.toMillis():(new Date(v).getTime()||0);}catch(e){return 0;}}
  function dt(v){var m=ms(v);return m?new Date(m).toLocaleString("pt-PT"):"";}
  function logado(){return typeof auth!=="undefined" && !!auth.currentUser && typeof usuarioRole!=="undefined" && !!usuarioRole;}
  function ehAdmin(){return logado() && usuarioRole==="admin";}
  function ehOperador(){return logado() && ["gerente","venda1","venda2"].indexOf(usuarioRole)>=0;}
  var ROT={PENDENTE:"⏳ Por confirmar",CONFIRMADA:"✅ Confirmada",REJEITADA:"❌ Rejeitada"};
  var COR={PENDENTE:"#b45309",CONFIRMADA:"#15803d",REJEITADA:"#b91c1c"};

  function grupos(filtrar){
    var m={}, ordem=[];
    lista.forEach(function(p){
      var k=p.vendaId||p.id;
      if(!m[k]){m[k]={chave:k,linhas:[],total:0,fatura:p.faturaNumero||"",cliente:p.cliente||"",vendedor:p.nomeUsuario||p.usuario||"",uid:p.uid,data:p.dataVenda||p.criadoEm,estado:p.estado,decidido:p.decididoPorUsuario||"",decididoEm:p.decididoEm,motivo:p.motivoRejeicao||""};ordem.push(k);}
      m[k].linhas.push(p); m[k].total+=Number(p.valor)||0;
    });
    var arr=ordem.map(function(k){return m[k];});
    if(filtrar){
      var de=filtro.de?new Date(filtro.de+"T00:00:00").getTime():0, ate=filtro.ate?new Date(filtro.ate+"T23:59:59").getTime():Infinity;
      arr=arr.filter(function(g){
        var t=ms(g.data);
        return (!filtro.estado||g.estado===filtro.estado)&&(!filtro.vend||g.uid===filtro.vend)&&t>=de&&t<=ate;
      });
    }
    return arr.sort(function(a,b){return filtro.estado==="PENDENTE"?ms(a.data)-ms(b.data):ms(b.data)-ms(a.data);});
  }
  function nPend(){return lista.filter(function(p){return p.estado==="PENDENTE";}).length?grupos(false).filter(function(g){return g.estado==="PENDENTE";}).length:0;}
  function achar(k){return grupos(false).filter(function(x){return x.chave===k;})[0];}

  /* ---------- ADMIN: cartão em Tesouraria ---------- */
  function cartaoAdmin(){
    var pg=document.getElementById("paginaTesouraria"); if(!pg) return;
    var c=document.getElementById("mdTpCard");
    if(!c){
      c=document.createElement("div"); c.id="mdTpCard"; c.className="card"; c.style.borderLeft="4px solid #b45309";
      var kpi=pg.querySelector(".kpi-grid");
      if(kpi) kpi.insertAdjacentElement("afterend",c); else pg.appendChild(c);
      c.addEventListener("click",function(ev){
        var t=ev.target, a=t.getAttribute&&t.getAttribute("data-acao"); if(!a) return;
        var k=t.getAttribute("data-k");
        if(a==="ok") confirmar(k); else if(a==="no") rejeitar(k);
      });
      c.addEventListener("change",function(ev){
        var t=ev.target, f=t.getAttribute&&t.getAttribute("data-f"); if(!f) return;
        filtro[f]=t.value; cartaoAdmin();
      });
    }
    var g=grupos(true), cont={PENDENTE:0,CONFIRMADA:0,REJEITADA:0};
    grupos(false).forEach(function(x){cont[x.estado]=(cont[x.estado]||0)+1;});
    var vend={}; lista.forEach(function(p){vend[p.uid]=p.nomeUsuario||p.usuario||p.uid;});
    var ativo=document.activeElement&&document.activeElement.getAttribute&&document.activeElement.getAttribute("data-f");
    var h='<h3 style="color:#b45309;margin-bottom:4px">🏦 Transferências de vendas</h3>'
      +'<div style="font-size:12px;color:#64748b;margin-bottom:10px">Vendas por transferência feitas pela gerente (substituição) e pelas vendedoras. O Banco STP só é creditado quando confirma aqui, depois de conferir o extrato.</div>'
      +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">';
    ["PENDENTE","CONFIRMADA","REJEITADA"].forEach(function(s){
      var on=filtro.estado===s;
      h+='<button type="button" onclick="window.mdTpEstado(\''+s+'\')" style="border:1px solid '+COR[s]+';background:'+(on?COR[s]:"#fff")+';color:'+(on?"#fff":COR[s])+';border-radius:20px;padding:6px 12px;font-size:13px;font-weight:700;cursor:pointer">'+ROT[s]+' ('+(cont[s]||0)+')</button>';
    });
    h+='</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;font-size:13px">'
      +'<select data-f="vend"><option value="">Todas as pessoas</option>'+Object.keys(vend).map(function(u){return '<option value="'+esc(u)+'"'+(filtro.vend===u?" selected":"")+'>'+esc(vend[u])+'</option>';}).join("")+'</select>'
      +'<label>De <input type="date" data-f="de" value="'+esc(filtro.de)+'"></label>'
      +'<label>Até <input type="date" data-f="ate" value="'+esc(filtro.ate)+'"></label></div>';
    if(!g.length) h+='<div style="padding:14px;text-align:center;color:#64748b">Nada nesta lista.</div>';
    g.forEach(function(x){
      h+='<div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-bottom:8px">'
        +'<div style="font-weight:700">'+(x.fatura?esc(x.fatura)+" · ":"")+esc(x.cliente||"Consumidor Final")+' — '+fmt(x.total)+'</div>'
        +'<div style="font-size:12px;color:#64748b">'+esc(x.vendedor)+' · '+esc(dt(x.data))+'</div>';
      x.linhas.forEach(function(l){h+='<div style="font-size:13px;margin-top:3px">• '+esc(l.produto)+' — '+fmt(l.valor)+'</div>';});
      if(x.estado==="PENDENTE"){
        h+='<div style="display:flex;gap:8px;margin-top:10px"><button type="button" data-acao="ok" data-k="'+esc(x.chave)+'" style="flex:1;background:#15803d;color:#fff;border:0;border-radius:8px;padding:10px;font-weight:700;cursor:pointer">✔ Confirmar</button>'
          +'<button type="button" data-acao="no" data-k="'+esc(x.chave)+'" style="flex:1;background:#b91c1c;color:#fff;border:0;border-radius:8px;padding:10px;font-weight:700;cursor:pointer">✖ Rejeitar</button></div>';
      } else {
        h+='<div style="font-size:12px;margin-top:6px;color:'+COR[x.estado]+';font-weight:700">'+ROT[x.estado]+' por '+esc(x.decidido)+' · '+esc(dt(x.decididoEm))+(x.motivo?' · Motivo: '+esc(x.motivo):'')+'</div>';
      }
      h+='</div>';
    });
    if(ativo) return atualizarSeSemFoco(c,h); c.innerHTML=h;
  }
  function atualizarSeSemFoco(c,h){ c.innerHTML=h; }
  window.mdTpEstado=function(s){filtro.estado=s;cartaoAdmin();};

  function bolinha(){
    var b=document.getElementById("btnPageTesouraria"); if(!b) return;
    var n=ehAdmin()?nPend():0, x=document.getElementById("mdTpBadge");
    if(!n){ if(x) x.remove(); return; }
    if(!x){ x=document.createElement("span"); x.id="mdTpBadge"; x.style.cssText="margin-left:6px;background:#b91c1c;color:#fff;border-radius:10px;padding:1px 7px;font-size:12px;font-weight:700"; b.appendChild(x); }
    x.textContent=n;
  }

  /* ---------- Operadores: cartão no Caixa ---------- */
  function cartaoOperador(){
    var pg=document.getElementById("paginaCaixa"); if(!pg) return;
    var c=document.getElementById("mdTpMinhas");
    if(!c){
      c=document.createElement("div"); c.id="mdTpMinhas"; c.className="card"; c.style.borderLeft="4px solid #b45309";
      var ref=document.getElementById("cardPainelTurnoAtual");
      if(ref) ref.insertAdjacentElement("afterend",c); else pg.appendChild(c);
    }
    var g=grupos(false).sort(function(a,b){return ms(b.data)-ms(a.data);}).slice(0,15);
    var h='<h3 style="color:#b45309;margin-bottom:4px">🏦 As minhas transferências</h3>'
      +'<div style="font-size:12px;color:#64748b;margin-bottom:8px">Vendas por transferência: não entram no dinheiro da gaveta. O ADMIN confirma quando conferir o banco.</div>';
    if(!g.length) h+='<div style="color:#64748b;font-size:13px">Sem transferências registadas.</div>';
    g.forEach(function(x){
      h+='<div style="border-top:1px solid #e2e8f0;padding:6px 0;font-size:13px"><b>'+(x.fatura?esc(x.fatura)+" · ":"")+esc(x.cliente||"Consumidor Final")+'</b> — '+fmt(x.total)
        +' <span style="color:'+COR[x.estado]+';font-weight:700">'+ROT[x.estado]+'</span>'
        +'<div style="font-size:11px;color:#64748b">'+esc(dt(x.data))+(x.estado==="REJEITADA"&&x.motivo?' · Motivo: '+esc(x.motivo):'')+'</div></div>';
    });
    c.innerHTML=h;
  }

  /* ---------- Aviso (sem bloquear) no fecho de turno ---------- */
  function avisoFecho(){
    try{
      var ref=document.getElementById("lblModalDinheiroEsperado"); if(!ref) return;
      var a=document.getElementById("mdTpAviso"); if(a) a.remove();
      if(!ehOperador()||typeof caixaAtualObj==="undefined"||!caixaAtualObj) return;
      var p=lista.filter(function(x){return x.estado==="PENDENTE"&&x.caixaId===caixaAtualObj.id;});
      if(!p.length) return;
      var tot=p.reduce(function(s,x){return s+(Number(x.valor)||0);},0);
      a=document.createElement("div"); a.id="mdTpAviso";
      a.style.cssText="margin:8px 0;padding:10px;border-radius:8px;background:#fffbeb;border:1px solid #f59e0b;color:#92400e;font-size:13px";
      a.innerHTML="⚠️ <b>Transferências por confirmar neste turno: "+fmt(tot)+"</b><br>Não são dinheiro físico. NÃO as conte nem as entregue como dinheiro. Depois do fecho, o ADMIN confirma no banco.";
      (ref.parentElement||ref).insertAdjacentElement("afterend",a);
    }catch(e){console.warn("6.24.9.3.3 aviso fecho:",e);}
  }
  var orig=null;
  function envolverFecho(){
    if(typeof window.abrirModalFecharCaixa==="function" && window.abrirModalFecharCaixa!==orig && !window.abrirModalFecharCaixa.__mdTp){
      orig=window.abrirModalFecharCaixa;
      var w=function(){var r=orig.apply(this,arguments); avisoFecho(); return r;};
      w.__mdTp=true; window.abrirModalFecharCaixa=w;
    }
  }

  /* ---------- ADMIN: confirmar / rejeitar ---------- */
  async function confirmar(k){
    if(ocupado) return; var g=achar(k); if(!g||!ehAdmin()||g.estado!=="PENDENTE") return;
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
          var ps=await tx.get(r.pend), ms_=await tx.get(r.mov), ts=await tx.get(r.tes);
          if(!ps.exists||ps.data().estado!=="PENDENTE") throw new Error("Esta transferência já foi decidida. Atualize a lista.");
          if(ms_.exists||ts.exists) throw new Error("Já existe registo de Tesouraria para uma linha desta venda. Nada foi creditado; reveja manualmente.");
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
    if(ocupado) return; var g=achar(k); if(!g||!ehAdmin()||g.estado!=="PENDENTE") return;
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

  /* ---------- Ligação aos dados ---------- */
  function renderTudo(){
    if(ehAdmin()){ cartaoAdmin(); bolinha();
      if(!avisado && nPend()>0){ avisado=true; setTimeout(function(){alert("🏦 Tem "+nPend()+" transferência(s) de vendas por confirmar (Tesouraria).");},600); }
    } else if(ehOperador()){ cartaoOperador(); }
  }
  function ligar(){
    try{
      envolverFecho();
      if(!logado()||!navigator.onLine) return;
      var uid=auth.currentUser.uid;
      if(unsub && unsubUid!==uid){ unsub(); unsub=null; lista=[]; avisado=false; }
      if(unsub) return;
      var q=db.collection("transferencias_pendentes");
      if(ehOperador()) q=q.where("uid","==",uid);
      else if(!ehAdmin()) return;
      unsubUid=uid;
      unsub=q.onSnapshot(function(s){
        lista=s.docs.map(function(d){return Object.assign({id:d.id},d.data());}); renderTudo();
      },function(e){ console.warn("6.24.9.3.3 transferencias_pendentes:",e&&e.message); if(unsub){unsub=null;} });
    }catch(e){ console.warn("6.24.9.3.3:",e); }
  }
  setInterval(function(){
    ligar();
    var b=document.getElementById("mdTpBtn"); if(b) b.remove(); /* remove botão flutuante antigo (6.24.9.3.2), se existir em cache */
    var m=document.getElementById("mdTpModal"); if(m) m.remove();
    if(ehAdmin()&&!document.getElementById("mdTpCard")) cartaoAdmin();
    if(ehOperador()&&!document.getElementById("mdTpMinhas")) cartaoOperador();
  },3000);
})();
