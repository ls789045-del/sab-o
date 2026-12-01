const SUPABASE_URL = 'https://xxxx.supabase.co';
const SUPABASE_KEY = 'eyJ...';
// ===== CONFIG =====
const SUPABASE_URL = 'https://SEU-PROJETO.supabase.co';
const SUPABASE_KEY = 'SUA_ANON_PUBLIC_KEY';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== ESTADO =====
let produtos = [];
let carrinho = JSON.parse(localStorage.getItem('carrinho') || '[]'); // [{id, qtd}]

const $ = (id) => document.getElementById(id);
const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const SEM_IMG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='200'><rect width='100%' height='100%' fill='%23e3ebe6'/><text x='50%' y='55%' font-size='60' text-anchor='middle'>🧼</text></svg>";
const img = (url) => `<img src="${url || SEM_IMG}" alt="" onerror="this.onerror=null;this.src='${SEM_IMG}'">`;

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

// ===== READ (loja) =====
async function carregarProdutos() {
  const { data, error } = await db.from('produtos').select('*').order('id');
  if (error) return toast('Erro ao carregar produtos');
  produtos = data;
  renderProdutos(); renderCarrinho(); renderAdmin();
}

function renderProdutos() {
  $('produtos').innerHTML = produtos.map(p => `
    <article class="card">
      ${img(p.imagem)}
      <div class="info">
        <h3>${p.nome}</h3>
        <p class="desc">${p.descricao || ''}</p>
        <span class="preco">${brl(p.preco)}</span>
        ${p.estoque > 0
          ? `<button class="btn" onclick="addCarrinho(${p.id})">Adicionar ao carrinho</button>`
          : `<span class="esgotado">Esgotado</span>`}
      </div>
    </article>`).join('');
}

// ===== CARRINHO =====
function salvarCarrinho() { localStorage.setItem('carrinho', JSON.stringify(carrinho)); }

function addCarrinho(id) {
  const p = produtos.find(x => x.id === id);
  const item = carrinho.find(x => x.id === id);
  if (item) {
    if (item.qtd >= p.estoque) return toast('Estoque máximo atingido');
    item.qtd++;
  } else carrinho.push({ id, qtd: 1 });
  salvarCarrinho(); renderCarrinho(); toast('Adicionado ao carrinho ✔');
}

function alterarQtd(id, delta) {
  const item = carrinho.find(x => x.id === id);
  const p = produtos.find(x => x.id === id);
  item.qtd += delta;
  if (item.qtd > p.estoque) item.qtd = p.estoque;
  if (item.qtd <= 0) carrinho = carrinho.filter(x => x.id !== id);
  salvarCarrinho(); renderCarrinho();
}

function totalCarrinho() {
  return carrinho.reduce((s, i) => {
    const p = produtos.find(x => x.id === i.id);
    return s + (p ? p.preco * i.qtd : 0);
  }, 0);
}

function renderCarrinho() {
  carrinho = carrinho.filter(i => produtos.some(p => p.id === i.id));
  $('contador').textContent = carrinho.reduce((s, i) => s + i.qtd, 0);
  $('itensCarrinho').innerHTML = carrinho.length ? carrinho.map(i => {
    const p = produtos.find(x => x.id === i.id);
    return `<div class="item">${img(p.imagem)}
      <div class="meta"><strong>${p.nome}</strong><br>${brl(p.preco)}</div>
      <div class="qtd">
        <button onclick="alterarQtd(${p.id},-1)">−</button>${i.qtd}
        <button onclick="alterarQtd(${p.id},1)">+</button>
      </div></div>`;
  }).join('') : '<p>Seu carrinho está vazio.</p>';
  $('total').textContent = brl(totalCarrinho());
}

function abrirCarrinho(abrir) {
  $('carrinho').classList.toggle('aberto', abrir);
  $('fundo').classList.toggle('oculto', !abrir);
}

// ===== CHECKOUT (CREATE pedido) =====
$('btnFinalizar').onclick = () => {
  if (!carrinho.length) return toast('Carrinho vazio');
  $('totalCheckout').textContent = brl(totalCarrinho());
  $('modalCheckout').classList.remove('oculto');
};
$('cancelarCheckout').onclick = () => $('modalCheckout').classList.add('oculto');

$('formCheckout').onsubmit = async (e) => {
  e.preventDefault();
  const itens = carrinho.map(i => {
    const p = produtos.find(x => x.id === i.id);
    return { id: p.id, nome: p.nome, preco: p.preco, qtd: i.qtd };
  });
  const { error } = await db.from('pedidos').insert({
    cliente_nome: $('cNome').value, telefone: $('cTelefone').value,
    endereco: $('cEndereco').value, itens, total: totalCarrinho()
  });
  if (error) return toast('Erro ao enviar pedido');

  // baixa de estoque
  for (const i of itens) {
    const p = produtos.find(x => x.id === i.id);
    await db.from('produtos').update({ estoque: Math.max(0, p.estoque - i.qtd) }).eq('id', i.id);
  }
  carrinho = []; salvarCarrinho();
  $('formCheckout').reset();
  $('modalCheckout').classList.add('oculto');
  abrirCarrinho(false);
  toast('Pedido realizado com sucesso! 🎉');
  carregarProdutos();
};

// ===== ADMIN: CRUD de produtos =====
function renderAdmin() {
  $('listaAdmin').innerHTML = produtos.map(p => `
    <div class="linha-admin">${img(p.imagem)}
      <span class="nome"><strong>${p.nome}</strong><br>${brl(p.preco)} • estoque: ${p.estoque}</span>
      <button class="btn" onclick="editarProduto(${p.id})">Editar</button>
      <button class="btn btn-danger" onclick="excluirProduto(${p.id})">Excluir</button>
    </div>`).join('');
}

$('formProduto').onsubmit = async (e) => {
  e.preventDefault();
  const dados = {
    nome: $('pNome').value, descricao: $('pDescricao').value,
    preco: parseFloat($('pPreco').value), imagem: $('pImagem').value,
    estoque: parseInt($('pEstoque').value)
  };
  const id = $('pId').value;
  const { error } = id
    ? await db.from('produtos').update(dados).eq('id', id)   // UPDATE
    : await db.from('produtos').insert(dados);               // CREATE
  if (error) return toast('Erro ao salvar');
  limparForm(); toast('Produto salvo ✔'); carregarProdutos();
};

function editarProduto(id) {
  const p = produtos.find(x => x.id === id);
  $('pId').value = p.id; $('pNome').value = p.nome; $('pDescricao').value = p.descricao || '';
  $('pPreco').value = p.preco; $('pImagem').value = p.imagem || ''; $('pEstoque').value = p.estoque;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function excluirProduto(id) {                          // DELETE
  if (!confirm('Excluir este produto?')) return;
  const { error } = await db.from('produtos').delete().eq('id', id);
  if (error) return toast('Erro ao excluir');
  toast('Produto excluído'); carregarProdutos();
}

function limparForm() { $('formProduto').reset(); $('pId').value = ''; }
$('btnCancelar').onclick = limparForm;

async function carregarPedidos() {
  const { data } = await db.from('pedidos').select('*').order('id', { ascending: false });
  $('listaPedidos').innerHTML = (data || []).map(p => `
    <div class="pedido">
      <strong>#${p.id}</strong> – ${p.cliente_nome} (${p.telefone})<br>
      ${p.endereco}<br>
      ${p.itens.map(i => `${i.qtd}x ${i.nome}`).join(', ')}<br>
      <strong>${brl(p.total)}</strong> • ${new Date(p.created_at).toLocaleString('pt-BR')}
    </div>`).join('') || '<p>Nenhum pedido ainda.</p>';
}

// ===== NAVEGAÇÃO =====
$('btnAdmin').onclick = () => {
  const emAdmin = !$('admin').classList.contains('oculto');
  $('admin').classList.toggle('oculto', emAdmin);
  $('loja').classList.toggle('oculto', !emAdmin);
  $('btnAdmin').textContent = emAdmin ? 'Admin' : 'Voltar à loja';
  if (!emAdmin) carregarPedidos();
};
$('btnCarrinho').onclick = () => abrirCarrinho(true);
$('fecharCarrinho').onclick = () => abrirCarrinho(false);
$('fundo').onclick = () => abrirCarrinho(false);

// ===== INÍCIO =====
carregarProdutos();
