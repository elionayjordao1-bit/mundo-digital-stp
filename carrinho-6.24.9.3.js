/* Mundo Digital STP — 6.24.9.3 — CARRINHO (venda com vários produtos, fatura única sequencial)
   Ficheiro ADICIONAL: não altera nenhuma função existente do index.html.
   - Venda de 1 produto: continua exatamente como antes (fluxo original).
   - Carrinho: 1 movimento "saida" por item, todos com o mesmo vendaId e o mesmo faturaNumero (FT-0001...).
   - Estorno, fecho de caixa, Tesouraria e relatórios continuam a ler movimentos "saida" normais.
   Reversão: remover a linha <script src="carrinho-6.24.9.3.js"> do index.html. */
(function(){
  "use strict";
  if(window.__mdCarrinhoInstalado) return;
  window.__mdCarrinhoInstalado = true;

  var FMT = function(n){ return (Number(n)||0).toLocaleString("pt-PT"); };
  var ESC = function(s){
    return String(s==null?"":s).replace(/[&<>"']/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  };
  var carrinho = [];
  var aProcessar = false;
  var tbodyReciboOriginal = null;

  /* ---------- helpers ---------- */
  function produtoPorId(id){ return todosProdutos.find(function(p){ return p.id===id; }); }
  function totalCarrinho(){ return carrinho.reduce(function(s,i){ return s + i.preco*i.qtd; },0); }
  function qtdNoCarrinho(produtoId, varianteId){
    return carrinho.reduce(function(s,i){
      if(i.produtoId!==produtoId) return s;
      if(varianteId!==undefined && i.varianteId!==varianteId) return s;
      return s+i.qtd;
    },0);
  }
  function varianteDoProduto(p, varianteId){
    if(!p || !p.temVariantes) return null;
    return v6230NormalizarVariantes(p.variantes).find(function(v){ return v.id===varianteId; }) || null;
  }
  /* Valida (com os dados em cache) se o carrinho cabe no stock. Devolve texto de erro ou "". */
  function validarStockCache(){
    var vistos = {};
    for(var k=0;k<carrinho.length;k++){
      var it = carrinho[k], p = produtoPorId(it.produtoId);
      if(!p) return "O produto \""+it.nome+"\" já não existe.";
      if(!vistos[it.produtoId]){
        vistos[it.produtoId]=1;
        if(qtdNoCarrinho(it.produtoId) > (Number(p.estoque)||0))
          return "Stock insuficiente para \""+it.nome+"\". Disponível: "+(Number(p.estoque)||0)+".";
      }
      if(p.temVariantes){
        var v = varianteDoProduto(p, it.varianteId);
        if(!v || v.ativo===false) return "Variante inválida ou inativa em \""+it.nome+"\".";
        if(qtdNoCarrinho(it.produtoId,it.varianteId) > (Number(v.quantidade)||0))
          return "Stock insuficiente da variante em \""+it.nome+"\". Disponível: "+(Number(v.quantidade)||0)+".";
      }
    }
    return "";
  }

  /* ---------- adicionar ao carrinho (a partir do modal de venda) ---------- */
  window.mdCarrinhoAdicionar = function(){
    if(!produtoVendaAtual) return;
    if(typeof f6240Beneficio!=="undefined" && f6240Beneficio)
      return alert("Remova o desconto/cupão antes de adicionar ao carrinho. Desconto e cupão só se aplicam a vendas de um único produto.");
    var p = produtoVendaAtual;
    var qtd = Math.floor(Number(modalProdQtd.value)||0);
    if(qtd<=0) return alert("Informe uma quantidade válida.");
    var varianteId = "", rotulo = "";
    if(p.temVariantes){
      var sel = document.getElementById("modalVarianteVenda");
      varianteId = sel ? sel.value : "";
      var v = varianteDoProduto(p, varianteId);
      if(!v || v.ativo===false) return alert("Selecione uma variante válida.");
      rotulo = v6230Rotulo(v);
    }
    var existente = carrinho.find(function(i){ return i.produtoId===p.id && i.varianteId===varianteId; });
    if(existente) existente.qtd += qtd;
    else carrinho.push({produtoId:p.id, nome:p.nome||"Produto", preco:Number(p.venda)||0, qtd:qtd, varianteId:varianteId, varianteRotulo:rotulo});
    var erro = validarStockCache();
    if(erro){
      if(existente) existente.qtd -= qtd; else carrinho.pop();
      return alert(erro);
    }
    fecharModalVenda();
    if(typeof f6240Reset==="function") f6240Reset();
    atualizarBarra();
  };

  /* ---------- UI: botão no modal, barra flutuante, modal do carrinho ---------- */
  function injetarUI(){
    var btnConf = document.getElementById("btnConfirmarVenda");
    if(btnConf && !document.getElementById("mdBtnAddCarrinho")){
      var b = document.createElement("button");
      b.id="mdBtnAddCarrinho"; b.type="button"; b.className="btn-secondary";
      b.style.cssText="flex:1 1 100%;padding:10px;font-weight:800;";
      b.innerHTML="➕ Adicionar ao carrinho (vender vários produtos)";
      b.onclick=window.mdCarrinhoAdicionar;
      btnConf.parentElement.insertBefore(b, btnConf);
    }
    if(!document.getElementById("mdBarraCarrinho")){
      var st=document.createElement("style");
      st.textContent="@media print{#mdBarraCarrinho,#mdModalCarrinho{display:none!important}}";
      document.head.appendChild(st);
      var bar=document.createElement("div");
      bar.id="mdBarraCarrinho";
      bar.style.cssText="position:fixed;right:14px;bottom:14px;z-index:900;display:none;";
      bar.innerHTML='<button type="button" class="btn-success" onclick="mdCarrinhoAbrir()" style="padding:12px 16px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.3);border-radius:28px;"></button>';
      document.body.appendChild(bar);
    }
    if(!document.getElementById("mdModalCarrinho")){
      var m=document.createElement("div");
      m.id="mdModalCarrinho"; m.className="modal-overlay hidden";
      m.innerHTML=
'<div class="modal-content" style="max-width:660px;">'+
' <h3 style="margin-top:0;color:#1e293b;border-bottom:2px solid #f1f5f9;padding-bottom:8px;">🛒 Carrinho — uma só fatura</h3>'+
' <div style="overflow-x:auto;"><table style="width:100%;font-size:13px;"><thead><tr><th style="text-align:left;">Produto</th><th>Preço</th><th>Qtd</th><th>Total</th><th></th></tr></thead><tbody id="mdCarLista"></tbody></table></div>'+
' <div style="background:#eff6ff;padding:10px;border-radius:8px;text-align:center;margin:12px 0;"><span style="font-size:13px;color:#64748b;">TOTAL A PAGAR:</span><h2 id="mdCarTotal" style="margin:0;color:#2563eb;">0 Db</h2></div>'+
' <label style="font-size:12px;font-weight:600;">Forma de Pagamento:</label>'+
' <select id="mdCarForma" onchange="mdCarrinhoRender()" style="margin-bottom:10px;"><option value="Dinheiro">Dinheiro (Numerário)</option><option value="Transferencia">Transferência / DobraPay</option><option value="Cartao">Cartão Multicaixa</option></select>'+
' <div id="mdCarBoxTroco"><label style="font-size:12px;font-weight:600;">Valor Entregue pelo Cliente (Db):</label>'+
' <input type="number" id="mdCarRecebido" oninput="mdCarrinhoRender()" placeholder="Ex: 500" style="margin-bottom:10px;">'+
' <div style="background:#f1f5f9;padding:8px;border-radius:6px;margin-bottom:10px;font-size:13px;">Troco a devolver: <b id="mdCarTroco" style="color:#10b981;">0 Db</b></div></div>'+
' <label style="font-size:12px;font-weight:600;">Nome do Cliente (Opcional):</label>'+
' <input type="text" id="mdCarCliente" placeholder="Ex: João Silva" style="margin-bottom:12px;">'+
' <div style="display:flex;gap:10px;flex-wrap:wrap;">'+
'  <button id="mdCarBtnConfirmar" type="button" class="btn-success" onclick="mdCarrinhoConfirmar()" style="flex:1;padding:12px;min-width:170px;">✅ Confirmar & Emitir Fatura</button>'+
'  <button type="button" class="btn-secondary" onclick="mdCarrinhoFechar()">➕ Adicionar mais produtos</button>'+
'  <button type="button" class="btn-danger" onclick="mdCarrinhoEsvaziar()">Esvaziar</button>'+
' </div></div>';
      document.body.appendChild(m);
    }
  }

  function atualizarBarra(){
    var bar=document.getElementById("mdBarraCarrinho"); if(!bar) return;
    var n=carrinho.reduce(function(s,i){return s+i.qtd;},0);
    if(!carrinho.length){ bar.style.display="none"; return; }
    bar.style.display="block";
    bar.firstChild.innerText="🛒 Carrinho ("+n+") — "+FMT(totalCarrinho())+" Db";
  }

  window.mdCarrinhoAbrir = function(){
    if(!carrinho.length) return;
    mdCarrinhoRender();
    document.getElementById("mdModalCarrinho").classList.remove("hidden");
  };
  window.mdCarrinhoFechar = function(){ document.getElementById("mdModalCarrinho").classList.add("hidden"); };
  window.mdCarrinhoEsvaziar = function(){
    if(!carrinho.length || confirm("Esvaziar o carrinho?")){
      carrinho=[]; mdCarrinhoFechar(); atualizarBarra();
    }
  };
  window.mdCarrinhoRemover = function(i){
    carrinho.splice(i,1);
    if(!carrinho.length){ mdCarrinhoFechar(); atualizarBarra(); return; }
    mdCarrinhoRender(); atualizarBarra();
  };
  window.mdCarrinhoQtd = function(i, valor){
    var it=carrinho[i]; if(!it) return;
    var anterior=it.qtd, nova=Math.floor(Number(valor)||0);
    if(nova<=0){ mdCarrinhoRender(); return alert("Quantidade inválida. Use Remover para tirar o item."); }
    it.qtd=nova;
    var erro=validarStockCache();
    if(erro){ it.qtd=anterior; alert(erro); }
    mdCarrinhoRender(); atualizarBarra();
  };
  window.mdCarrinhoRender = function(){
    var lista=document.getElementById("mdCarLista"); if(!lista) return;
    lista.innerHTML=carrinho.map(function(it,i){
      return '<tr><td style="text-align:left;"><b>'+ESC(it.nome)+'</b>'+(it.varianteRotulo?'<br><small>'+ESC(it.varianteRotulo)+'</small>':'')+'</td>'+
        '<td>'+FMT(it.preco)+'</td>'+
        '<td><input type="number" min="1" value="'+it.qtd+'" onchange="mdCarrinhoQtd('+i+',this.value)" style="width:70px;margin:0;"></td>'+
        '<td><b>'+FMT(it.preco*it.qtd)+'</b></td>'+
        '<td><button type="button" class="btn-danger btn-acao" onclick="mdCarrinhoRemover('+i+')">✖</button></td></tr>';
    }).join("");
    var total=totalCarrinho();
    document.getElementById("mdCarTotal").innerText=FMT(total)+" Db";
    var forma=document.getElementById("mdCarForma").value;
    document.getElementById("mdCarBoxTroco").style.display = forma==="Dinheiro" ? "block":"none";
    var rec=Number(document.getElementById("mdCarRecebido").value)||0;
    document.getElementById("mdCarTroco").innerText = rec>=total ? FMT(rec-total)+" Db" : "0 Db (Valor insuficiente)";
  };

  /* ---------- confirmar: gravação única e atómica ---------- */
  window.mdCarrinhoConfirmar = async function(){
    if(aProcessar) return alert("Venda em processamento. Aguarde.");
    if(!carrinho.length) return alert("O carrinho está vazio.");
    var erroCache=validarStockCache(); if(erroCache) return alert(erroCache);
    var forma=document.getElementById("mdCarForma").value;
    var recebido=Number(document.getElementById("mdCarRecebido").value)||0;
    var cliente=document.getElementById("mdCarCliente").value.trim()||"Consumidor Final";
    var itens=carrinho.map(function(i){ return {produtoId:i.produtoId,nome:i.nome,preco:i.preco,qtd:i.qtd,varianteId:i.varianteId,varianteRotulo:i.varianteRotulo}; });
    var total=itens.reduce(function(s,i){return s+i.preco*i.qtd;},0);
    if(total<=0) return alert("Total inválido.");
    if(forma==="Dinheiro" && recebido<total) return alert("Valor recebido ("+recebido+" Db) é menor que o total a pagar ("+total+" Db)!");
    var operador=auth.currentUser;
    if(!operador) return alert("Sessão expirada. Volte a entrar.");
    if(["admin","venda1","venda2","gerente"].indexOf(usuarioRole)<0) return alert("Perfil sem autorização para vender.");
    if(usuarioRole==="gerente" && !(window.f611EmSubstituicaoOperacional && window.f611EmSubstituicaoOperacional()===true))
      return alert("GERENTE: ative a Substituição Operacional antes de vender.");
    var caixaVendaId=caixaAtualObj ? caixaAtualObj.id : null;
    if(!caixaVendaId || caixaAtualObj.estado!=="aberto" || caixaAtualObj.uid!==operador.uid)
      return alert("Abra o seu próprio Caixa/Turno antes de vender.");

    var btn=document.getElementById("mdCarBtnConfirmar");
    aProcessar=true; btn.disabled=true;
    try{
      var agora=new Date();
      var contRef=db.collection("contadores").doc("fatura_venda");
      var vendaId=db.collection("movimentacoes").doc().id;
      var movRefs=itens.map(function(){ return db.collection("movimentacoes").doc(); });
      var prodIds=[]; itens.forEach(function(i){ if(prodIds.indexOf(i.produtoId)<0) prodIds.push(i.produtoId); });
      var faturaNumero="";

      await db.runTransaction(async function(tx){
        /* ===== 1) TODAS AS LEITURAS ===== */
        var caixaDoc=await tx.get(db.collection("caixas").doc(caixaVendaId));
        if(!caixaDoc.exists||caixaDoc.data().estado!=="aberto"||caixaDoc.data().uid!==operador.uid)
          throw new Error("Caixa inexistente, fechado ou pertencente a outro operador.");
        if(usuarioRole==="gerente"){
          var subDoc=await tx.get(db.collection("substituicoes_operacionais").doc(operador.uid));
          if(!subDoc.exists||subDoc.data().estado!=="ativa"||subDoc.data().contexto!=="substituicao_operacional"||subDoc.data().uid!==operador.uid)
            throw new Error("Substituição operacional da gerente não está ativa.");
        }
        var contDoc=await tx.get(contRef);
        var prodDocs={};
        for(var a=0;a<prodIds.length;a++){
          var pd=await tx.get(db.collection("produtos").doc(prodIds[a]));
          if(!pd.exists) throw new Error("Um produto do carrinho já não existe.");
          prodDocs[prodIds[a]]=pd;
        }
        var saldoRef=db.collection("tesouraria_saldos").doc("banco_stp"), saldoDoc=null;
        var porTransferencia=(forma==="Transferencia");
        var pendente=porTransferencia && ["gerente","venda1","venda2"].indexOf(usuarioRole)>=0; /* 6.24.9.3.2: gerente não credita o Banco; fica por confirmar pelo ADMIN */
        if(porTransferencia && !pendente){
          saldoDoc=await tx.get(saldoRef);
          if(!saldoDoc.exists) throw new Error("A conta Banco STP / DobraPay ainda não está inicializada na Tesouraria. A venda não foi gravada; peça ao ADMIN para inicializar a conta.");
        }

        /* ===== 2) VALIDAÇÕES E CÁLCULO (nada é escrito antes de tudo estar válido) ===== */
        var ultimo=(contDoc.exists ? (Number(contDoc.data().ultimo)||0) : 0)+1;
        faturaNumero="FT-"+String(ultimo).padStart(4,"0");
        var updPorProduto={}, linhas=[];
        prodIds.forEach(function(pid){
          var data=prodDocs[pid].data();
          var somaQtd=itens.filter(function(i){return i.produtoId===pid;}).reduce(function(s,i){return s+i.qtd;},0);
          var est=Number(data.estoque)||0;
          if(est<somaQtd) throw new Error("Estoque insuficiente de \""+(data.nome||"produto")+"\". Restam "+est+".");
          updPorProduto[pid]={estoque:est-somaQtd};
          if(data.temVariantes) updPorProduto[pid].__vars=v6230NormalizarVariantes(data.variantes);
        });
        itens.forEach(function(it,idx){
          var data=prodDocs[it.produtoId].data();
          if((Number(data.venda)||0)!==it.preco)
            throw new Error("O preço de \""+it.nome+"\" foi alterado. Remova o item do carrinho e volte a adicioná-lo.");
          var variantePayload={};
          if(data.temVariantes){
            var vars=updPorProduto[it.produtoId].__vars;
            var k=vars.findIndex(function(v){return v.id===it.varianteId;});
            if(k<0) throw new Error("Variante inválida em \""+it.nome+"\".");
            if(vars[k].ativo===false||Number(vars[k].quantidade)<it.qtd) throw new Error("Stock insuficiente ou variante inativa em \""+it.nome+"\".");
            vars[k].quantidade=Number(vars[k].quantidade)-it.qtd;
            variantePayload={varianteId:vars[k].id,varianteCor:vars[k].cor||"",varianteOpcao:vars[k].opcao||"",variante:v6230Rotulo(vars[k])};
          } else if(it.varianteId){
            throw new Error("O produto \""+it.nome+"\" mudou (já não tem variantes). Refaça o carrinho.");
          }
          linhas.push({idx:idx,it:it,data:data,variantePayload:variantePayload});
        });

        /* ===== 3) TODAS AS ESCRITAS ===== */
        if(contDoc.exists) tx.update(contRef,{ultimo:ultimo,ultimoUid:operador.uid,atualizadoEm:agora});
        else tx.set(contRef,{ultimo:ultimo,ultimoUid:operador.uid,atualizadoEm:agora});

        prodIds.forEach(function(pid){
          var u=updPorProduto[pid], upd={estoque:u.estoque};
          if(u.__vars) upd.variantes=u.__vars;
          tx.update(db.collection("produtos").doc(pid),upd);
        });

        linhas.forEach(function(L){
          var it=L.it, movRef=movRefs[L.idx], linha=it.preco*it.qtd;
          var custoUnit=Number(L.data.compra)||0;
          var payload={
            produto:it.nome, produtoId:it.produtoId, tipo:"saida", quantidade:it.qtd, valor:linha,
            precoTabelaTotal:linha, precoTabelaUnit:it.preco, descontoValor:0, descontoPercent:0, precoFinalTotal:linha,
            custoUnitarioVenda:custoUnit, custoTotalVenda:custoUnit*it.qtd,
            formaPagamento:forma, cliente:cliente,
            usuario:operador.email, nomeUsuario:usuarioNome||"Funcionário",
            uid:operador.uid, role:usuarioRole, data:agora, caixaId:caixaVendaId,
            vendaId:vendaId, faturaId:vendaId, faturaNumero:faturaNumero, vendaMulti:true,
            itemIndex:L.idx+1, totalItens:itens.length, totalVenda:total
          };
          Object.keys(L.variantePayload).forEach(function(k){ payload[k]=L.variantePayload[k]; });
          tx.set(movRef,payload);

          if(pendente){
            tx.set(db.collection("transferencias_pendentes").doc(movRef.id),{
              estado:"PENDENTE", vendaMovimentoId:movRef.id, vendaId:vendaId, faturaNumero:faturaNumero,
              produto:it.nome, cliente:cliente, valor:linha,
              uid:operador.uid, usuario:operador.email||"", nomeUsuario:usuarioNome||"Funcionário",
              role:usuarioRole, caixaId:caixaVendaId, dataVenda:agora, criadoEm:agora,
              itemIndex:L.idx+1, totalItens:itens.length, totalVenda:total
            });
          } else if(porTransferencia){
            var movEntradaRef=db.collection("movimentacoes").doc("venda_transf_"+movRef.id);
            var tesRef=db.collection("tesouraria_movimentos").doc("venda_transf_"+movRef.id);
            tx.set(movEntradaRef,{
              produto:"Recebimento por transferência — Venda "+it.nome,
              tipo:"transferencia_entrada", quantidade:1, valor:linha,
              formaPagamento:"Transferencia - Venda (não físico)", cliente:cliente,
              usuario:operador.email||"", nomeUsuario:usuarioNome||"Funcionário",
              uid:operador.uid, role:usuarioRole, data:agora, caixaId:caixaVendaId,
              origem:"venda_transferencia", vendaMovimentoId:movRef.id,
              tesourariaMovimentoId:tesRef.id, impactoReceita:false,
              vendaId:vendaId, faturaNumero:faturaNumero
            });
            tx.set(tesRef,{
              tipo:"recebimento_venda_transferencia", origem:"cliente_externo", destino:"banco_stp",
              moedaOrigem:"STN", moedaDestino:"STN", valorOrigem:0, valorDestino:linha,
              taxaReferencia:null, taxaAplicada:null, margemDb:0,
              observacao:"Venda "+it.nome+" — "+cliente+" — "+faturaNumero,
              vendaMovimentoId:movRef.id, movimentoCaixaId:movEntradaRef.id,
              usuario:operador.email||"", nomeUsuario:usuarioNome||"Funcionário",
              uid:operador.uid, role:usuarioRole, data:agora,
              vendaId:vendaId, faturaNumero:faturaNumero
            });
          }
        });

        if(porTransferencia && !pendente){
          var saldoAntes=Number(saldoDoc.data().saldo)||0;
          tx.update(saldoRef,{
            saldo:saldoAntes+total, moeda:"STN", atualizadoEm:agora,
            atualizadoPorUid:operador.uid, atualizadoPorUsuario:operador.email||"",
            origemCalculo:"ledger_tesouraria", ultimaOperacao:"recebimento_venda_transferencia",
            ultimaVendaId:movRefs[0].id
          });
        }
      });

      var troco=forma==="Dinheiro" ? recebido-total : 0;
      var reciboItens=itens.map(function(i){ return {nome:i.nome+(i.varianteRotulo?" ("+i.varianteRotulo+")":""),qtd:i.qtd,preco:i.preco,total:i.preco*i.qtd}; });
      carrinho=[]; mdCarrinhoFechar(); atualizarBarra();
      document.getElementById("mdCarRecebido").value=""; document.getElementById("mdCarCliente").value="";
      imprimirReciboMulti({data:new Date().toLocaleString("pt-PT"),cliente:cliente,vendedor:usuarioNome||"Funcionário",fatura:faturaNumero,itens:reciboItens,total:total,pagamento:(forma==="Transferencia"&&["gerente","venda1","venda2"].indexOf(usuarioRole)>=0)?"Transferencia (por confirmar)":forma,troco:troco});
    }catch(e){
      alert("Erro ao processar venda: "+(e.message||e)+"\nNada foi gravado. O carrinho foi mantido.");
    }finally{
      aProcessar=false; btn.disabled=false;
    }
  };

  /* ---------- recibo com várias linhas ---------- */
  function guardarTbodyOriginal(){
    var tb=document.querySelector("#areaImpressaoRecibo tbody");
    if(tb && tbodyReciboOriginal===null) tbodyReciboOriginal=tb.innerHTML;
    return tb;
  }
  function restaurarRecibo(){
    var tb=document.querySelector("#areaImpressaoRecibo tbody");
    if(tb && tbodyReciboOriginal!==null) tb.innerHTML=tbodyReciboOriginal;
    var f=document.getElementById("mdReciboFatura"); if(f) f.style.display="none";
  }
  function imprimirReciboMulti(d){
    document.body.classList.remove("print-encomenda");
    var tb=guardarTbodyOriginal(); if(!tb) return alert("Recibo não disponível.");
    document.getElementById("reciboData").innerText=d.data;
    document.getElementById("reciboCliente").innerText=d.cliente;
    var vend=String(d.vendedor||"Funcionário"); if(vend.indexOf("@")>=0) vend="Funcionário";
    document.getElementById("reciboVendedor").innerText=vend;
    var f=document.getElementById("mdReciboFatura");
    if(!f){
      f=document.createElement("p"); f.id="mdReciboFatura"; f.style.cssText="margin:2px 0;";
      f.innerHTML="<b>Fatura:</b> <span></span>";
      var pData=document.getElementById("reciboData").parentElement;
      pData.parentElement.insertBefore(f,pData);
    }
    f.style.display="block"; f.lastChild.innerText=d.fatura||"";
    tb.innerHTML=d.itens.map(function(i){
      return '<tr><td style="border:none;text-align:left;padding:4px 0;">'+ESC(i.nome)+'</td>'+
             '<td style="border:none;text-align:center;padding:4px 0;">'+i.qtd+' x '+FMT(i.preco)+'</td>'+
             '<td style="border:none;text-align:right;padding:4px 0;">'+FMT(i.total)+' Db</td></tr>';
    }).join("");
    document.getElementById("reciboTotal").innerText=FMT(d.total);
    document.getElementById("reciboPagamento").innerText=d.pagamento;
    var tr=document.getElementById("reciboTrocoRow");
    if(d.pagamento==="Dinheiro"){ tr.style.display="block"; document.getElementById("reciboTroco").innerText=FMT(d.troco); }
    else tr.style.display="none";
    window.print();
  }
  /* Qualquer recibo normal (1 produto, encomenda, etc.) volta primeiro ao formato original. */
  var reciboOriginal=window.emitirReciboComprovativo;
  if(typeof reciboOriginal==="function"){
    window.emitirReciboComprovativo=function(){ restaurarRecibo(); return reciboOriginal.apply(this,arguments); };
  }
  window.addEventListener("afterprint", restaurarRecibo);

  /* Recibo do histórico: se o movimento pertence a uma fatura de carrinho, reimprime a fatura completa. */
  var histOriginal=window.emitirReciboHistorico;
  if(typeof histOriginal==="function"){
    window.emitirReciboHistorico=async function(movId){
      var m=(typeof todasMovimentacoes!=="undefined") ? todasMovimentacoes.find(function(x){return x.id===movId;}) : null;
      if(!(m && m.tipo==="saida" && m.vendaId && m.faturaNumero)) return histOriginal.apply(this,arguments);
      var grupo=todasMovimentacoes.filter(function(x){return x.tipo==="saida"&&x.vendaId===m.vendaId;})
        .sort(function(a,b){return (Number(a.itemIndex)||0)-(Number(b.itemIndex)||0);});
      var vendedor=await obterNomeUsuarioParaComprovativo(m.uid,m.nomeUsuario);
      var dataMov=obterDataMovimentacaoParaRecibo(m.data);
      var total=grupo.reduce(function(s,x){return s+(Number(x.valor)||0);},0);
      imprimirReciboMulti({
        data:dataMov.toLocaleString("pt-PT"), cliente:m.cliente||"Consumidor Final", vendedor:vendedor, fatura:m.faturaNumero,
        itens:grupo.map(function(x){
          var q=Number(x.quantidade)||1, t=Number(x.valor)||0;
          return {nome:(x.produto||"Produto")+(x.variante?" ("+x.variante+")":""),qtd:q,preco:q>0?t/q:t,total:t};
        }),
        total:total, pagamento:m.formaPagamento||"Dinheiro", troco:0
      });
    };
  }

  /* ---------- arranque ---------- */
  injetarUI();
  atualizarBarra();
  try{ auth.onAuthStateChanged(function(){ carrinho=[]; atualizarBarra(); }); }catch(e){}
})();
