// CONFIGURAÇÃO FIREBASE
const firebaseConfig = { databaseURL: "https://trizon-enterprise-default-rtdb.firebaseio.com" };
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let Store = { produtos: [], pedidos: [], usuarios: [{user:'admin', pass:'123', role:'admin'}] };
let userLogado = null;
let carrinho = [];
let itensDespacho = [];

// SINCRONIZAÇÃO NUVEM
db.ref('/').on('value', (snapshot) => {
    const data = snapshot.val();
    if (data) {
        Store = data;
        renderTudo();
    }
});
function sync() { db.ref('/').set(Store); }

function auth() {
    const u = document.getElementById('user-input').value;
    const p = document.getElementById('pass-input').value;
    const f = Store.usuarios.find(x => x.user === u && x.pass === p);
    if(f) {
        userLogado = f;
        document.getElementById('login-screen').classList.add('hidden');
        document.getElementById('main-system').classList.remove('hidden');
        document.getElementById('welcome-msg').innerText = `OPERADOR: ${u.toUpperCase()}`;
        document.querySelectorAll('.admin-only').forEach(e => e.classList.toggle('hidden', f.role !== 'admin'));
        showSection('section-vendas');
    } else alert("ACESSO NEGADO");
}

function showSection(id) {
    document.querySelectorAll('.content-section').forEach(s => s.classList.add('hidden'));
    document.getElementById(id).classList.remove('hidden');
}

// BUSCA DE PRODUTOS (PARA VENDA E DESPACHO)
function buscarProduto() {
    const b = document.getElementById('p-busca').value.toLowerCase();
    const r = document.getElementById('busca-resultados'); r.innerHTML = '';
    if(!b) return;
    Store.produtos.filter(p => p.nome.toLowerCase().includes(b) || p.id.includes(b)).forEach(p => {
        const btn = document.createElement('button');
        btn.style = "width:100%; text-align:left; padding:10px; background:#fff; border:1px solid #ccc;";
        btn.innerHTML = `[${p.id}] ${p.nome} | ESTOQUE: ${p.qtd}`;
        btn.onclick = () => {
            let q = prompt(`QTD DE ${p.nome}:`, "1");
            if(q > 0) { carrinho.push({...p, qtdVenda: parseInt(q), precoEditado: p.varejo}); renderCarrinho(); }
            r.innerHTML = ''; document.getElementById('p-busca').value='';
        };
        r.appendChild(btn);
    });
}

function renderCarrinho() {
    const b = document.getElementById('lista-carrinho'); b.innerHTML = '';
    let total = 0;
    carrinho.forEach((i, idx) => {
        let sub = i.precoEditado * i.qtdVenda; total += sub;
        b.innerHTML += `<tr><td>${i.id}</td><td>${i.nome}</td>
        <td><input type="number" value="${i.qtdVenda}" onchange="carrinho[${idx}].qtdVenda=parseInt(this.value);renderCarrinho()"></td>
        <td><input type="number" value="${i.precoEditado}" onchange="carrinho[${idx}].precoEditado=parseFloat(this.value);renderCarrinho()"></td>
        <td>${sub.toFixed(2)}</td><td><button onclick="carrinho.splice(${idx},1);renderCarrinho()">X</button></td></tr>`;
    });
    const d = parseFloat(document.getElementById('p-desconto').value) || 0;
    document.getElementById('total-pedido-venda').value = `R$ ${(total * (1 - d/100)).toFixed(2)}`;
}

// LOGICA DE DESPACHO (NÃO DESCONTA ESTOQUE)
function buscarProdutoDespacho() {
    const b = document.getElementById('d-busca').value.toLowerCase();
    const r = document.getElementById('despacho-resultados'); r.innerHTML = '';
    if(!b) return;
    Store.produtos.filter(p => p.nome.toLowerCase().includes(b) || p.id.includes(b)).forEach(p => {
        const btn = document.createElement('button');
        btn.style = "width:100%; text-align:left; padding:10px; background:#eee;";
        btn.innerHTML = `[${p.id}] ${p.nome}`;
        btn.onclick = () => {
            let q = prompt(`QTD PARA DESPACHO:`, "1");
            if(q > 0) { itensDespacho.push({...p, qtdVenda: parseInt(q)}); renderItensDespacho(); }
            r.innerHTML = ''; document.getElementById('d-busca').value='';
        };
        r.appendChild(btn);
    });
}

function renderItensDespacho() {
    const b = document.getElementById('lista-despacho'); b.innerHTML = '';
    itensDespacho.forEach((i, idx) => {
        b.innerHTML += `<tr><td>${i.id}</td><td>${i.nome}</td><td>${i.qtdVenda}</td><td>${i.varejo}</td><td>${(i.qtdVenda*i.varejo).toFixed(2)}</td>
        <td><button onclick="itensDespacho.splice(${idx},1);renderItensDespacho()">X</button></td></tr>`;
    });
}

function imprimirDespachoDireto() {
    const cliente = document.getElementById('d-cliente').value.toUpperCase() || "NÃO INFORMADO";
    if(!itensDespacho.length) return alert("ADICIONE ITENS");
    const area = document.getElementById('area-impressao');
    let rows = itensDespacho.map(i => `<tr><td>${i.id}</td><td>${i.nome}</td><td>${i.qtdVenda}</td><td>R$ ${i.varejo}</td><td>R$ ${(i.qtdVenda*i.varejo).toFixed(2)}</td></tr>`).join('');
    let total = itensDespacho.reduce((a,b) => a + (b.qtdVenda*b.varejo), 0);
    
    area.innerHTML = `
        <center><h2>TRIZON IMPORTS LTDA - ORDEM DE DESPACHO</h2></center><hr>
        <p><b>EMPRESA/CLIENTE:</b> ${cliente}</p>
        <p><b>DATA:</b> ${new Date().toLocaleDateString()} | <b>RESPONSÁVEL:</b> ${userLogado.user}</p>
        <table border="1" width="100%" style="border-collapse:collapse">
            <thead><tr><th>SKU</th><th>PRODUTO</th><th>QTD</th><th>UNIT.</th><th>TOTAL</th></tr></thead>
            <tbody>${rows}</tbody>
        </table>
        <h3 align="right">TOTAL ESTIMADO: R$ ${total.toFixed(2)}</h3>
        <p align="center">_____________________________<br>Conferido por</p>
    `;
    window.print();
}

function limparDespacho() { itensDespacho = []; renderItensDespacho(); document.getElementById('d-cliente').value=''; }

// FATURAMENTO E VENDAS (Mexe no estoque)
function finalizarPedidoVenda() {
    if(!carrinho.length) return;
    const p = {
        id: "PED" + Math.floor(1000 + Math.random()*9000),
        data: new Date().toLocaleDateString(),
        cliente: document.getElementById('p-cliente').value.toUpperCase() || "GERAL",
        vendedor: userLogado.user.toUpperCase(),
        itens: [...carrinho],
        total: parseFloat(document.getElementById('total-pedido-venda').value.replace('R$ ','')),
        status: 'PENDENTE'
    };
    if(!Store.pedidos) Store.pedidos = [];
    Store.pedidos.push(p); sync();
    alert("PEDIDO SALVO PARA FATURAMENTO!"); carrinho = []; renderCarrinho();
}

function executarFaturamento() {
    const id = document.getElementById('fat-id').value;
    const p = Store.pedidos.find(x => x.id === id);
    p.status = 'FATURADO';
    p.doc = document.getElementById('fat-doc').value;
    p.endereco = document.getElementById('fat-endereco').value;
    p.forma = document.getElementById('fat-forma').value;
    // BAIXA REAL DO ESTOQUE SÓ NO FATURAMENTO
    p.itens.forEach(i => {
        let prod = Store.produtos.find(x => x.id == i.id);
        if(prod) prod.qtd -= i.qtdVenda;
    });
    sync(); fecharModais();
}

// GESTÃO DE ESTOQUE (ADMIN)
function salvarProduto() {
    if(userLogado.role !== 'admin') return;
    let sku = document.getElementById('est-sku').value || Math.floor(1000 + Math.random()*9000).toString();
    const p = {
        id: sku, nome: document.getElementById('est-nome').value.toUpperCase(),
        custo: parseFloat(document.getElementById('est-custo').value),
        varejo: parseFloat(document.getElementById('est-varejo').value),
        atacado: parseFloat(document.getElementById('est-atacado').value),
        qtd: parseInt(document.getElementById('est-qtd').value)
    };
    if(!Store.produtos) Store.produtos = [];
    const index = Store.produtos.findIndex(x => x.id === sku);
    if(index > -1) Store.produtos[index] = p; else Store.produtos.push(p);
    sync(); fecharModais();
}

// RENDERS GERAIS
function renderTudo() {
    renderEstoque();
    renderFaturamento();
    renderDash();
    renderUsers();
}

function renderEstoque() {
    const b = document.getElementById('body-estoque'); b.innerHTML = '';
    if(!Store.produtos) return;
    Store.produtos.forEach(p => {
        b.innerHTML += `<tr><td>${p.id}</td><td>${p.nome}</td>
        <td>${userLogado.role==='admin'?p.custo:'***'}</td><td>${p.varejo}</td><td>${p.atacado}</td><td>${p.qtd}</td>
        <td>${userLogado.role==='admin'?`<button onclick="removerProd('${p.id}')">X</button>`:'-'}</td></tr>`;
    });
}

function renderFaturamento() {
    const b = document.getElementById('body-faturamento'); b.innerHTML = '';
    if(!Store.pedidos) return;
    Store.pedidos.filter(p => p.status === 'PENDENTE').forEach(p => {
        b.innerHTML += `<tr><td>${p.id}</td><td>${p.cliente}</td><td>R$ ${p.total.toFixed(2)}</td><td>${p.vendedor}</td>
        <td><button onclick="abrirFaturar('${p.id}')">CONFIRMAR</button></td></tr>`;
    });
}

function renderDash() {
    const hoje = new Date().toLocaleDateString();
    const faturados = (Store.pedidos || []).filter(p => p.status === 'FATURADO' && p.data === hoje);
    document.getElementById('dash-faturado').innerText = "R$ " + faturados.reduce((a,b)=>a+b.total,0).toFixed(2);
    document.getElementById('dash-pendente').innerText = "R$ " + (Store.pedidos || []).filter(p=>p.status==='PENDENTE').reduce((a,b)=>a+b.total,0).toFixed(2);
    renderDashTable();
}

function renderDashTable() {
    const b = document.getElementById('busca-hist').value.toLowerCase();
    const body = document.getElementById('body-dash-table'); body.innerHTML = '';
    if(!Store.pedidos) return;
    Store.pedidos.filter(p => p.id.toLowerCase().includes(b) || p.cliente.toLowerCase().includes(b)).reverse().forEach(p => {
        body.innerHTML += `<tr onclick="alert('VENDEDOR: ${p.vendedor}\\nDOC: ${p.doc || 'N/A'}\\nPAGTO: ${p.forma || 'N/A'}')">
        <td>${p.id}</td><td>${p.cliente}</td><td>${p.data}</td><td>R$ ${p.total.toFixed(2)}</td><td>${p.status}</td></tr>`;
    });
}

function renderUsers() {
    const b = document.getElementById('body-users'); b.innerHTML = '';
    Store.usuarios.forEach((u, i) => {
        b.innerHTML += `<tr><td>${u.user}</td><td>${u.pass}</td><td>${u.role}</td>
        <td><button onclick="Store.usuarios.splice(${i},1);sync()">X</button></td></tr>`;
    });
}

function criarUser() {
    Store.usuarios.push({user: document.getElementById('u-user').value, pass: document.getElementById('u-pass').value, role: document.getElementById('u-role').value});
    sync();
}

function abrirFaturar(id) { document.getElementById('fat-id').value = id; document.getElementById('modal-faturar').classList.remove('hidden'); }
function abrirModalEstoque() { document.getElementById('modal-estoque').classList.remove('hidden'); }
function fecharModais() { document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden')); }
function logout() { location.reload(); }
function removerProd(id) { Store.produtos = Store.produtos.filter(p=>p.id!==id); sync(); }