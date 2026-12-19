import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    updateProfile,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    getFirestore,
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const isFirebaseReady = !firebaseConfig.apiKey.startsWith("YOUR_");
let auth = null;
let db = null;

if (isFirebaseReady) {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
}

const searchInput = document.getElementById('searchInput');
const navLinks = document.querySelectorAll('.nav-link');
const mobileNavLinks = document.querySelectorAll('.mobile-nav-link');
const filterPills = document.querySelectorAll('.filter-pill');
const bestsellerFilter = document.getElementById('bestsellerFilter');
const mobileBestsellerFilter = document.getElementById('mobileBestsellerFilter');
const shopLightRoast = document.getElementById('shopLightRoast');
const menuToggle = document.getElementById('menuToggle');
const mobileMenu = document.getElementById('mobileMenu');
const backBtn = document.getElementById('backBtn');
const welcomeText = document.getElementById('welcomeText');
const authActionBtn = document.getElementById('authActionBtn');
const profileAvatar = document.getElementById('profileAvatar');
const bottomNavItems = document.querySelectorAll('.bottom-nav-item');
const coffeeCards = document.querySelectorAll('.coffee-card');
const emptyState = document.getElementById('emptyState');
const toast = document.getElementById('selectionToast');

const overlay = document.getElementById('overlay');
const cartDrawer = document.getElementById('cartDrawer');
const openCartBtn = document.getElementById('openCartBtn');
const mobileCartTab = document.getElementById('mobileCartTab');
const mobileProfileTab = document.getElementById('mobileProfileTab');
const closeCartBtn = document.getElementById('closeCartBtn');
const cartItemsContainer = document.getElementById('cartItems');
const cartSubtotal = document.getElementById('cartSubtotal');
const desktopCartCount = document.getElementById('desktopCartCount');
const mobileCartCount = document.getElementById('mobileCartCount');
const checkoutBtn = document.getElementById('checkoutBtn');
const clearCartBtn = document.getElementById('clearCartBtn');

const authModal = document.getElementById('authModal');
const closeAuthBtn = document.getElementById('closeAuthBtn');
const authTitle = document.getElementById('authTitle');
const authForm = document.getElementById('authForm');
const authName = document.getElementById('authName');
const authEmail = document.getElementById('authEmail');
const authPassword = document.getElementById('authPassword');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const authStatus = document.getElementById('authStatus');
const toggleAuthMode = document.getElementById('toggleAuthMode');

let activeFilter = 'all';
let onlyBestsellers = false;
let isSignUpMode = false;
let currentUser = null;
let cart = [];
let inventory = {};
let toastTimer;

function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, 2500);
}

function getDefaultInventory() {
    const defaults = {};
    coffeeCards.forEach(card => {
        defaults[card.dataset.id] = parseInt(card.dataset.stock, 10);
    });
    return defaults;
}

function getCartQty(id) {
    const item = cart.find(entry => entry.id === id);
    return item ? item.qty : 0;
}

function getRemainingStock(id) {
    const stored = typeof inventory[id] === 'number' ? inventory[id] : 0;
    return Math.max(0, stored - getCartQty(id));
}

function renderInventory() {
    coffeeCards.forEach(card => {
        const id = card.dataset.id;
        const remaining = getRemainingStock(id);
        const stockText = card.querySelector('.stockText');
        const soldOutBadge = card.querySelector('.soldOutBadge');
        const arrowBtn = card.querySelector('.arrowBtn');
        const isSoldOut = remaining <= 0;

        card.classList.toggle('sold-out', isSoldOut);
        soldOutBadge.classList.toggle('hidden', !isSoldOut);
        arrowBtn.disabled = isSoldOut;
        stockText.textContent = isSoldOut ? 'Sold Out' : remaining + ' available';
    });
}

async function loadInventory() {
    const defaults = getDefaultInventory();
    const savedLocal = localStorage.getItem('obsidians_inventory');
    inventory = savedLocal ? { ...defaults, ...JSON.parse(savedLocal) } : { ...defaults };

    if (isFirebaseReady && db) {
        try {
            const snap = await getDocs(collection(db, 'beans'));
            if (snap.empty) {
                for (const card of coffeeCards) {
                    const id = card.dataset.id;
                    await setDoc(doc(db, 'beans', id), {
                        name: card.dataset.name,
                        price: parseFloat(card.dataset.price),
                        stock: inventory[id]
                    });
                }
            } else {
                snap.forEach(docSnap => {
                    const data = docSnap.data();
                    if (typeof data.stock === 'number') {
                        inventory[docSnap.id] = data.stock;
                    }
                });
                localStorage.setItem('obsidians_inventory', JSON.stringify(inventory));
            }
        } catch (error) {
            console.log(error);
        }
    }

    clampCartToInventory();
    renderInventory();
    renderCart();
}

async function saveBeanStock(id) {
    localStorage.setItem('obsidians_inventory', JSON.stringify(inventory));
    if (isFirebaseReady && db) {
        const card = document.querySelector('.coffee-card[data-id="' + id + '"]');
        try {
            await setDoc(doc(db, 'beans', id), {
                name: card ? card.dataset.name : id,
                price: card ? parseFloat(card.dataset.price) : 0,
                stock: inventory[id]
            });
        } catch (error) {
            console.log(error);
        }
    }
}

function clampCartToInventory() {
    let changed = false;
    cart = cart
        .map(item => {
            const maxStock = typeof inventory[item.id] === 'number' ? inventory[item.id] : 0;
            if (item.qty > maxStock) {
                changed = true;
                return { ...item, qty: maxStock };
            }
            return item;
        })
        .filter(item => item.qty > 0);

    if (changed) {
        saveCart();
    }
}

function filterCoffees() {
    const query = searchInput.value.trim().toLowerCase();
    let visibleCount = 0;

    coffeeCards.forEach(card => {
        const name = card.dataset.name.toLowerCase();
        const notes = card.dataset.notes.toLowerCase();
        const category = card.dataset.category;
        const roast = card.dataset.roast;
        const isBestseller = card.dataset.bestseller === 'true';

        const matchesSearch = name.includes(query) || notes.includes(query);
        const matchesFilter = activeFilter === 'all' || category === activeFilter || roast === activeFilter;
        const matchesBestseller = !onlyBestsellers || isBestseller;

        if (matchesSearch && matchesFilter && matchesBestseller) {
            card.style.display = 'flex';
            visibleCount++;
        } else {
            card.style.display = 'none';
        }
    });

    emptyState.style.display = visibleCount === 0 ? 'block' : 'none';
}

function setFilter(filterValue) {
    activeFilter = filterValue;

    navLinks.forEach(item => {
        item.classList.toggle('active', item.dataset.filter === filterValue);
    });

    mobileNavLinks.forEach(item => {
        item.classList.toggle('active', item.dataset.filter === filterValue);
    });

    filterPills.forEach(pill => {
        pill.classList.toggle('active', pill.dataset.filter === filterValue);
    });

    filterCoffees();
}

function toggleBestsellers() {
    onlyBestsellers = !onlyBestsellers;
    bestsellerFilter.classList.toggle('active', onlyBestsellers);
    mobileBestsellerFilter.classList.toggle('active', onlyBestsellers);
    filterCoffees();
}

function updateUserUI(user) {
    currentUser = user;
    if (user) {
        const displayName = user.displayName || user.email.split('@')[0];
        welcomeText.textContent = 'Welcome back, ' + displayName + '!';
        authActionBtn.textContent = 'SIGN OUT';
        profileAvatar.textContent = displayName.charAt(0).toUpperCase();
        profileAvatar.classList.remove('hidden');
    } else {
        welcomeText.textContent = 'Welcome, Guest!';
        authActionBtn.textContent = 'SIGN IN';
        profileAvatar.classList.add('hidden');
    }
}

function getLocalCartKey() {
    return currentUser ? 'obsidians_cart_' + currentUser.uid : 'obsidians_cart_guest';
}

async function loadCart() {
    if (isFirebaseReady && db && currentUser) {
        try {
            const cartRef = doc(db, 'carts', currentUser.uid);
            const snap = await getDoc(cartRef);
            cart = snap.exists() && Array.isArray(snap.data().items) ? snap.data().items : [];
        } catch (error) {
            console.log(error);
            cart = [];
        }
    } else {
        const saved = localStorage.getItem(getLocalCartKey());
        cart = saved ? JSON.parse(saved) : [];
    }
    clampCartToInventory();
    renderInventory();
    renderCart();
}

async function saveCart() {
    localStorage.setItem(getLocalCartKey(), JSON.stringify(cart));
    if (isFirebaseReady && db && currentUser) {
        try {
            const cartRef = doc(db, 'carts', currentUser.uid);
            await setDoc(cartRef, {
                items: cart,
                updatedAt: Date.now()
            });
        } catch (error) {
            console.log(error);
        }
    }
}

function renderCart() {
    const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
    const totalPrice = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

    desktopCartCount.textContent = totalQty;
    mobileCartCount.textContent = totalQty;
    cartSubtotal.textContent = '$' + totalPrice.toFixed(2);

    cartItemsContainer.innerHTML = '';

    if (cart.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'cart-empty';
        empty.textContent = 'Your cart is empty.';
        cartItemsContainer.appendChild(empty);
        return;
    }

    cart.forEach(item => {
        const row = document.createElement('div');
        row.className = 'cart-item';

        const img = document.createElement('img');
        img.src = item.image;
        img.alt = item.name;

        const info = document.createElement('div');
        info.className = 'cart-item-info';

        const title = document.createElement('h4');
        title.textContent = item.name;

        const price = document.createElement('p');
        price.className = 'cart-item-price';
        price.textContent = '$' + (item.price * item.qty).toFixed(2);

        const controls = document.createElement('div');
        controls.className = 'qty-controls';

        const decBtn = document.createElement('button');
        decBtn.type = 'button';
        decBtn.className = 'qtyBtn';
        decBtn.textContent = '-';
        decBtn.addEventListener('click', () => changeQty(item.id, -1));

        const qtyText = document.createElement('span');
        qtyText.textContent = item.qty;

        const incBtn = document.createElement('button');
        incBtn.type = 'button';
        incBtn.className = 'qtyBtn';
        incBtn.textContent = '+';
        incBtn.disabled = getRemainingStock(item.id) <= 0;
        incBtn.addEventListener('click', () => changeQty(item.id, 1));

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'removeItemBtn';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', () => removeFromCart(item.id));

        controls.appendChild(decBtn);
        controls.appendChild(qtyText);
        controls.appendChild(incBtn);
        controls.appendChild(removeBtn);

        info.appendChild(title);
        info.appendChild(price);
        info.appendChild(controls);

        row.appendChild(img);
        row.appendChild(info);
        cartItemsContainer.appendChild(row);
    });
}

function addToCart(product) {
    if (getRemainingStock(product.id) <= 0) {
        showToast(product.name + ' is sold out');
        return;
    }

    const existing = cart.find(item => item.id === product.id);
    if (existing) {
        existing.qty += 1;
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            price: product.price,
            image: product.image,
            qty: 1
        });
    }
    renderInventory();
    renderCart();
    saveCart();
    showToast('Added ' + product.name + ' to cart');
}

function changeQty(id, delta) {
    const item = cart.find(entry => entry.id === id);
    if (!item) return;

    if (delta > 0 && getRemainingStock(id) <= 0) {
        showToast(item.name + ' is sold out');
        return;
    }

    item.qty += delta;
    if (item.qty <= 0) {
        cart = cart.filter(entry => entry.id !== id);
    }
    renderInventory();
    renderCart();
    saveCart();
}

function removeFromCart(id) {
    cart = cart.filter(entry => entry.id !== id);
    renderInventory();
    renderCart();
    saveCart();
}

function openCart() {
    authModal.classList.remove('open');
    cartDrawer.classList.add('open');
    overlay.classList.add('open');
}

function openAuthModal() {
    cartDrawer.classList.remove('open');
    authStatus.textContent = '';
    authModal.classList.add('open');
    overlay.classList.add('open');
}

function closePanels() {
    cartDrawer.classList.remove('open');
    authModal.classList.remove('open');
    overlay.classList.remove('open');
}

function setAuthMode(signUp) {
    isSignUpMode = signUp;
    authTitle.textContent = signUp ? 'Create Account' : 'Sign In';
    authSubmitBtn.textContent = signUp ? 'Sign Up' : 'Sign In';
    toggleAuthMode.textContent = signUp ? 'Already have an account? Sign In' : 'Need an account? Sign Up';
    authName.classList.toggle('hidden', !signUp);
    authName.required = signUp;
    authStatus.textContent = '';
}

searchInput.addEventListener('input', filterCoffees);

navLinks.forEach(link => {
    link.addEventListener('click', function () {
        setFilter(link.dataset.filter);
    });
});

mobileNavLinks.forEach(link => {
    link.addEventListener('click', function () {
        setFilter(link.dataset.filter);
        mobileMenu.classList.remove('open');
    });
});

filterPills.forEach(pill => {
    pill.addEventListener('click', function () {
        setFilter(pill.dataset.filter);
    });
});

bestsellerFilter.addEventListener('click', toggleBestsellers);
mobileBestsellerFilter.addEventListener('click', toggleBestsellers);

menuToggle.addEventListener('click', function () {
    mobileMenu.classList.toggle('open');
});

shopLightRoast.addEventListener('click', function () {
    setFilter('light');
    window.location.href = '#coffee';
});

backBtn.addEventListener('click', function () {
    setFilter('all');
    if (onlyBestsellers) {
        toggleBestsellers();
    }
    showToast('Returned to Explore');
});

coffeeCards.forEach(card => {
    const btn = card.querySelector('.arrowBtn');
    btn.addEventListener('click', function () {
        addToCart({
            id: card.dataset.id,
            name: card.dataset.name,
            price: parseFloat(card.dataset.price),
            image: card.dataset.image
        });
    });
});

openCartBtn.addEventListener('click', openCart);
mobileCartTab.addEventListener('click', openCart);
closeCartBtn.addEventListener('click', closePanels);
closeAuthBtn.addEventListener('click', closePanels);
overlay.addEventListener('click', closePanels);

clearCartBtn.addEventListener('click', function () {
    cart = [];
    renderInventory();
    renderCart();
    saveCart();
    showToast('Cart cleared');
});

checkoutBtn.addEventListener('click', async function () {
    if (cart.length === 0) {
        showToast('Your cart is empty');
        return;
    }
    if (!currentUser) {
        openAuthModal();
        authStatus.textContent = 'Please sign in to place your order.';
        return;
    }

    for (const item of cart) {
        const currentStock = typeof inventory[item.id] === 'number' ? inventory[item.id] : 0;
        inventory[item.id] = Math.max(0, currentStock - item.qty);
        await saveBeanStock(item.id);
    }

    cart = [];
    renderInventory();
    renderCart();
    saveCart();
    closePanels();
    showToast('Order placed!');
});

authActionBtn.addEventListener('click', async function () {
    if (currentUser) {
        if (isFirebaseReady && auth) {
            await signOut(auth);
        } else {
            localStorage.removeItem('obsidians_demo_user');
            updateUserUI(null);
            await loadCart();
        }
        showToast('Signed out');
    } else {
        setAuthMode(false);
        openAuthModal();
    }
});

mobileProfileTab.addEventListener('click', function () {
    if (!currentUser) {
        setAuthMode(false);
        openAuthModal();
    } else {
        showToast('Signed in as ' + (currentUser.displayName || currentUser.email));
    }
});

toggleAuthMode.addEventListener('click', function () {
    setAuthMode(!isSignUpMode);
});

authForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    const email = authEmail.value.trim();
    const password = authPassword.value;
    const displayName = authName.value.trim();

    authStatus.textContent = isSignUpMode ? 'Creating account...' : 'Signing in...';

    if (isFirebaseReady && auth) {
        try {
            if (isSignUpMode) {
                const cred = await createUserWithEmailAndPassword(auth, email, password);
                if (displayName) {
                    await updateProfile(cred.user, { displayName });
                }
                updateUserUI(cred.user);
            } else {
                await signInWithEmailAndPassword(auth, email, password);
            }
            authForm.reset();
            closePanels();
            showToast(isSignUpMode ? 'Account created!' : 'Signed in!');
        } catch (error) {
            authStatus.textContent = error.message;
        }
    } else {
        const demoUser = {
            uid: email.toLowerCase(),
            email: email,
            displayName: displayName || email.split('@')[0]
        };
        localStorage.setItem('obsidians_demo_user', JSON.stringify(demoUser));
        updateUserUI(demoUser);
        await loadCart();
        authForm.reset();
        closePanels();
        showToast(isSignUpMode ? 'Account created!' : 'Signed in!');
    }
});

bottomNavItems.forEach(item => {
    item.addEventListener('click', function () {
        bottomNavItems.forEach(btn => btn.classList.remove('active'));
        item.classList.add('active');
        if (item.dataset.tab === 'Home') {
            closePanels();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (item.dataset.tab === 'Orders') {
            showToast('Orders');
        }
    });
});

loadInventory();

if (isFirebaseReady && auth) {
    onAuthStateChanged(auth, async user => {
        updateUserUI(user);
        await loadCart();
    });
} else {
    const savedUser = localStorage.getItem('obsidians_demo_user');
    updateUserUI(savedUser ? JSON.parse(savedUser) : null);
    loadCart();
}
