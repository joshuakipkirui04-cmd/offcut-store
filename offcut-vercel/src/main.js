import "./styles.css";
import { inject } from "@vercel/analytics";
import { supabase, isCloudConfigured, SELLER_EMAIL as ENV_SELLER_EMAIL, WHATSAPP_PHONE as ENV_WHATSAPP_PHONE, uploadGarmentBlob } from "./supabaseClient.js";

// Enable Vercel Web Analytics safely
try { inject(); } catch (_e) {}

(function () {
      const STORAGE_KEY = "offcut_kenya_store_v4";
      const SELLER_EMAIL = ENV_SELLER_EMAIL;
      const WHATSAPP_PHONE = ENV_WHATSAPP_PHONE;
      const ALL_CATEGORIES = ["Tees", "Hoodies", "Jackets", "Jeans", "Trousers", "Shorts", "Shirts", "Dresses", "Shoes", "Bags", "Caps & Hats", "Accessories", "New Drops"];

      const SAMPLE_PHOTOS = [
        "/images/tee-black-front.png",
        "/images/hoodie-charcoal-front.png",
        "/images/varsity-front.png",
        "/images/tee-sand-front.png",
        "/images/track-crimson-front.png",
        "/images/utility-olive-front.png"
      ];

      const DEFAULT_PRODUCTS = [
        {
          id: "offcut-1",
          name: "Heavy Blank Tee — Washed Black",
          price: 2800,
          category: "Tees",
          color: "Black",
          seller: "Offcut Nairobi",
          sizes: ["S", "M", "L", "XL"],
          stock: 8,
          description: "300gsm garment-dyed cotton jersey with dropped shoulders and enzyme-washed matte finish.",
          image: SAMPLE_PHOTOS[0],
          backImage: "/images/tee-black-back.png"
        },
        {
          id: "offcut-2",
          name: "Arch Heavyweight Hoodie",
          price: 5500,
          category: "Hoodies",
          color: "Charcoal",
          seller: "Offcut Nairobi",
          sizes: ["M", "L", "XL"],
          stock: 5,
          description: "480gsm brushed fleece pullover hoodie in charcoal grey. Double-lined hood, zero restocks.",
          image: SAMPLE_PHOTOS[1],
          backImage: "/images/hoodie-charcoal-back.png"
        },
        {
          id: "offcut-3",
          name: "Leather-Sleeve Varsity Jacket",
          price: 12500,
          category: "Jackets",
          color: "Black",
          seller: "Offcut Nairobi",
          sizes: ["M", "L"],
          stock: 3,
          description: "Heavy melton wool body paired with cream pebbled sleeves and striped rib-knit trim.",
          image: SAMPLE_PHOTOS[2],
          backImage: "/images/varsity-back.png"
        },
        {
          id: "offcut-4",
          name: "Boxy Blank Tee — Bone",
          price: 2600,
          category: "Tees",
          color: "Sand",
          seller: "Offcut Nairobi",
          sizes: ["S", "M", "L", "XL"],
          stock: 11,
          description: "Crisp unbleached bone heavyweight cotton tee cut in a relaxed boxy silhouette.",
          image: SAMPLE_PHOTOS[3]
        },
        {
          id: "offcut-5",
          name: "Crimson Paneled Track Jacket",
          price: 6800,
          category: "Jackets",
          color: "Crimson",
          seller: "Offcut Nairobi",
          sizes: ["S", "M", "L"],
          stock: 4,
          description: "Water-repellent crinkle nylon track jacket with deep crimson chevron panels and zip pockets.",
          image: SAMPLE_PHOTOS[4]
        },
        {
          id: "offcut-6",
          name: "Washed Olive Utility Jacket",
          price: 7200,
          category: "Jackets",
          color: "Olive",
          seller: "Offcut Nairobi",
          sizes: ["M", "L", "XL"],
          stock: 6,
          description: "Heavy cotton duck canvas chore jacket in washed olive with four utility pockets.",
          image: SAMPLE_PHOTOS[5]
        }
      ];

      const DEFAULT_ORDERS = [];

      // State
      let state = {
        mode: "buyer", // "buyer" | "seller"
        view: "grid", // "grid" (scroll default) | "rack"
        category: "All",
        colorFilter: "All",
        search: "",
        sort: "newest",
        hoveredIdx: 0,
        detailProductId: null,
        selectedSize: "M",
        deliveryMethod: "pickup", // "pickup" | "rider"
        user: null, // { name, email, phone, isSeller }
        accounts: [], // registered buyer accounts saved locally
        sellerPassword: "1234",
        sellerUnlocked: false,
        sellerShopName: "Offcut Nairobi",
        sellerTab: "upload",
        orderFilter: "All",
        deliveryPin: null, // "upload" | "inventory" | "orders"
        detailAngle: "front",
        showroomFlippedId: null,
        uploadImage: SAMPLE_PHOTOS[0],
        uploadBackImage: null,
        samplePhotoIdx: 0,
        uploadMode: "single", // "single" | "bulk"
        bulkQueue: [],
        invSearch: "",
        invCat: "All",
        invStatus: "all", // "all" | "instock" | "low" | "out"
        invSort: "newest",
        invSelected: [],
        products: DEFAULT_PRODUCTS.slice(),
        cart: [],
        orders: DEFAULT_ORDERS.slice(),
        pendingMpesa: null
      };

      function loadSavedState() {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (!raw) return;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.products) && parsed.products.length > 0) {
            state.products = parsed.products;
          }
          if (Array.isArray(parsed.orders)) {
            state.orders = parsed.orders.filter(function (o) {
              return !(o && o.id === "ORD-101" && o.receipt === "TK84M9P2Q1");
            });
          }
          if (Array.isArray(parsed.cart)) {
            state.cart = parsed.cart;
          }
          if (Array.isArray(parsed.accounts)) {
            state.accounts = parsed.accounts;
          }
          if (typeof parsed.sellerPassword === "string" && parsed.sellerPassword.length >= 4) {
            state.sellerPassword = parsed.sellerPassword;
          }
          if (parsed.user && parsed.user.email) {
            state.user = parsed.user;
            state.sellerUnlocked = Boolean(parsed.user.isSeller);
          }
        } catch (_err) {
          // Ignore storage errors in restricted environments
        }
      }

      function persistState() {
        try {
          localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              products: state.products,
              orders: state.orders,
              cart: state.cart,
              accounts: state.accounts,
              sellerPassword: state.sellerPassword,
              user: state.user
            })
          );
        } catch (_err) {
          // Ignore storage quota or sandbox restrictions
        }
      }

      function formatKES(amount) {
        return "KSh " + Number(amount || 0).toLocaleString("en-KE");
      }

      function showToast(message, accent) {
        const container = document.getElementById("toast-container");
        const toast = document.createElement("div");
        const borderColor = accent === "mpesa" ? "border-[#43b02a]" : "border-white/20";
        toast.className =
          "toast-anim pointer-events-auto bg-[#1b1b1f] border " +
          borderColor +
          " text-[#f2f0ec] px-4 py-2.5 rounded-xl text-xs shadow-2xl flex items-center gap-2";
        toast.textContent = message;
        container.appendChild(toast);
        window.setTimeout(function () {
          toast.style.opacity = "0";
          toast.style.transition = "opacity 0.25s ease";
          window.setTimeout(function () {
            toast.remove();
          }, 260);
        }, 2800);
      }

      function getFilteredProducts() {
        const q = state.search.trim().toLowerCase();
        let list = state.products.filter(function (p) {
          const catMatch = state.category === "All" || p.category === state.category;
          const colorMatch = state.colorFilter === "All" || (p.color || "Black") === state.colorFilter;
          const qMatch =
            !q ||
            p.name.toLowerCase().includes(q) ||
            p.seller.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            (p.color || "").toLowerCase().includes(q);
          return catMatch && colorMatch && qMatch;
        });

        if (state.sort === "price-asc") {
          list = list.slice().sort(function (a, b) { return a.price - b.price; });
        } else if (state.sort === "price-desc") {
          list = list.slice().sort(function (a, b) { return b.price - a.price; });
        }
        return list;
      }



      /* ==================== RENDER GRID ==================== */
      function renderGrid() {
        const grid = document.getElementById("product-grid");
        const products = getFilteredProducts();
        document.getElementById("grid-result-count").textContent =
          "Showing " + products.length + (products.length === 1 ? " garment" : " garments");

        if (products.length === 0) {
          grid.innerHTML =
            '<div class="col-span-full py-16 text-center text-[#524d47] text-sm font-medium">No clothes found matching your filter.</div>';
          return;
        }

        grid.innerHTML = products
          .map(function (p) {
            const soldOut = p.stock <= 0;
            return (
              '<article class="product-card bg-white border border-black/10 rounded-2xl overflow-hidden flex flex-col shadow-sm">' +
              '<button type="button" data-open-id="' + p.id + '" class="relative aspect-[3/4] bg-[#f4f1ec] overflow-hidden text-left p-3 flex items-center justify-center">' +
              '<img src="' + p.image + '" alt="' + escapeHtml(p.name) + '" loading="lazy" decoding="async" class="w-full h-full object-contain hover:scale-105 transition-transform duration-300" />' +
              (soldOut
                ? '<span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/95 text-[10px] font-bold uppercase tracking-[0.12em] text-red-600 shadow-sm">Sold Out</span>'
                : '<span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/90 text-[10px] font-bold uppercase tracking-[0.12em] text-[#141416] shadow-sm">' + escapeHtml(p.category) + "</span>") +
              "</button>" +
              '<div class="p-3.5 flex-1 flex flex-col justify-between gap-2.5">' +
              "<div>" +
              '<p class="text-[10px] uppercase tracking-[0.12em] text-[#6b6660]">' + escapeHtml(p.seller) + "</p>" +
              '<h3 class="font-editorial italic text-xl text-[#141416] leading-snug mt-0.5">' + escapeHtml(p.name) + "</h3>" +
              '<p class="text-xs font-extrabold text-[#141416] mt-1">' + formatKES(p.price) + "</p>" +
              "</div>" +
              '<div class="flex items-center gap-2">' +
              '<button type="button" data-open-id="' + p.id + '" class="flex-1 py-1.5 rounded-full border border-black/20 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#141416] hover:bg-black/5">Details</button>' +
              '<button type="button" data-quick-add="' + p.id + '" ' + (soldOut ? "disabled" : "") + ' class="flex-1 py-1.5 rounded-full bg-[#141416] text-white disabled:opacity-30 text-[10px] font-bold uppercase tracking-[0.12em] hover:bg-[#2c2c30]">+ Cart</button>' +
              "</div>" +
              "</div>" +
              "</article>"
            );
          })
          .join("");
      }

      /* ==================== DETAIL MODAL ==================== */
      function openDetailModal(productId) {
        const products = getFilteredProducts();
        const idx = products.findIndex(function (p) { return p.id === productId; });
        const product = idx >= 0 ? products[idx] : state.products.find(function (p) { return p.id === productId; });
        if (!product) return;

        state.detailProductId = product.id;
        state.selectedSize = product.sizes[0] || "M";

        state.detailAngle = "front";
        document.getElementById("detail-img").src = product.image;
        document.getElementById("detail-img").alt = product.name;
        const angleWrap = document.getElementById("detail-angle-toggle");
        if (product.backImage) {
          angleWrap.classList.remove("hidden");
          updateDetailAngleUI();
        } else {
          angleWrap.classList.add("hidden");
        }
        document.getElementById("detail-index").textContent =
          String((idx >= 0 ? idx : 0) + 1).padStart(2, "0") + " / " + String(Math.max(1, products.length)).padStart(2, "0");
        document.getElementById("detail-seller").textContent = product.seller;
        document.getElementById("detail-name").textContent = product.name;
        document.getElementById("detail-price").textContent = formatKES(product.price);
        document.getElementById("detail-desc").textContent = product.description || "Limited-run piece uploaded directly by the seller.";

        const stockBadge = document.getElementById("detail-stock-badge");
        const soldOut = product.stock <= 0;
        stockBadge.textContent = soldOut ? "Sold Out" : product.stock + " in stock";
        stockBadge.className =
          "text-[10px] uppercase tracking-[0.12em] px-2.5 py-0.5 rounded-full " +
          (soldOut ? "bg-red-500/20 text-red-300" : "bg-white/10 text-[#f2f0ec]");

        renderDetailSizes(product.sizes);

        const waMsg = encodeURIComponent(
          "Hi Offcut! I am interested in " + product.name + " (" + formatKES(product.price) + "). Is it available?"
        );
        document.getElementById("detail-whatsapp-link").href = "https://wa.me/" + WHATSAPP_PHONE + "?text=" + waMsg;
        document.getElementById("detail-add-cart-btn").disabled = soldOut;
        document.getElementById("detail-buy-mpesa-btn").disabled = soldOut;
        document.getElementById("detail-modal").classList.remove("hidden");
      }

      function renderDetailSizes(sizes) {
        const wrap = document.getElementById("detail-sizes");
        wrap.innerHTML = sizes
          .map(function (sz) {
            const active = sz === state.selectedSize;
            return (
              '<button type="button" data-select-size="' + sz + '" class="px-4 py-1.5 rounded-lg text-xs font-semibold border transition-colors ' +
              (active ? "bg-[#f2f0ec] text-[#131315] border-[#f2f0ec]" : "border-white/20 text-[#97948e] hover:text-[#f2f0ec]") +
              '">' + sz + "</button>"
            );
          })
          .join("");
      }

      function updateDetailAngleUI() {
        const isFront = state.detailAngle === "front";
        document.getElementById("detail-front-btn").className =
          "px-3.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] transition-colors " +
          (isFront ? "bg-[#141416] text-white" : "text-[#524d47] hover:text-[#141416]");
        document.getElementById("detail-back-btn").className =
          "px-3.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] transition-colors " +
          (!isFront ? "bg-[#141416] text-white" : "text-[#524d47] hover:text-[#141416]");
      }

      function closeDetailModal() {
        document.getElementById("detail-modal").classList.add("hidden");
        state.detailProductId = null;
      }

      function stepDetailModal(dir) {
        if (!state.detailProductId) return;
        const products = getFilteredProducts();
        if (products.length < 2) return;
        const idx = products.findIndex(function (p) { return p.id === state.detailProductId; });
        const nextIdx = (idx + dir + products.length) % products.length;
        state.hoveredIdx = nextIdx;
        openDetailModal(products[nextIdx].id);
      }

      /* ==================== CART ==================== */
      function addToCart(productId, size) {
        const product = state.products.find(function (p) { return p.id === productId; });
        if (!product || product.stock <= 0) {
          showToast("This piece is currently sold out.");
          return false;
        }
        const chosenSize = size || product.sizes[0] || "M";
        const existing = state.cart.find(function (item) {
          return item.productId === productId && item.size === chosenSize;
        });

        const totalInCartForProduct = state.cart
          .filter(function (i) { return i.productId === productId; })
          .reduce(function (sum, i) { return sum + i.qty; }, 0);

        if (totalInCartForProduct >= product.stock) {
          showToast("Maximum available stock (" + product.stock + ") already in cart.");
          return false;
        }

        if (existing) {
          existing.qty += 1;
        } else {
          state.cart.push({
            productId: product.id,
            name: product.name,
            price: product.price,
            image: product.image,
            size: chosenSize,
            qty: 1
          });
        }
        persistState();
        renderCart();
        const badge = document.getElementById("cart-count-badge");
        if (badge) {
          badge.classList.remove("cart-pop");
          void badge.offsetWidth;
          badge.classList.add("cart-pop");
        }
        showToast("Added " + product.name + " (" + chosenSize + ") to bag");
        return true;
      }

      function getCartTotals() {
        const subtotal = state.cart.reduce(function (sum, i) { return sum + i.price * i.qty; }, 0);
        const deliveryFee = state.cart.length > 0 && state.deliveryMethod === "rider" ? 300 : 0;
        return {
          count: state.cart.reduce(function (sum, i) { return sum + i.qty; }, 0),
          subtotal: subtotal,
          deliveryFee: deliveryFee,
          total: subtotal + deliveryFee
        };
      }

      function renderCart() {
        const totals = getCartTotals();
        document.getElementById("cart-count-badge").textContent = String(totals.count);
        document.getElementById("cart-drawer-sub").textContent =
          totals.count + (totals.count === 1 ? " item selected" : " items selected");
        document.getElementById("cart-subtotal").textContent = formatKES(totals.subtotal);
        document.getElementById("cart-delivery").textContent =
          totals.deliveryFee > 0 ? formatKES(totals.deliveryFee) : "Free";
        document.getElementById("cart-total").textContent = formatKES(totals.total);
        document.getElementById("checkout-mpesa-btn").disabled = state.cart.length === 0;

        const list = document.getElementById("cart-items-list");
        if (state.cart.length === 0) {
          list.innerHTML =
            '<div class="h-full flex flex-col items-center justify-center text-center py-12">' +
            '<p class="font-editorial italic text-2xl text-[#f2f0ec]">Your bag is empty</p>' +
            '<p class="text-xs text-[#97948e] mt-1">Browse the rail and add clothes to pay via M-Pesa.</p>' +
            "</div>";
          return;
        }

        list.innerHTML = state.cart
          .map(function (item, idx) {
            return (
              '<div class="flex gap-3 bg-[#131315] border border-white/10 rounded-xl p-3">' +
              '<img src="' + item.image + '" alt="' + escapeHtml(item.name) + '" class="w-16 h-20 rounded-lg object-cover bg-[#18181b]" />' +
              '<div class="flex-1 min-w-0 flex flex-col justify-between">' +
              "<div>" +
              '<div class="flex items-start justify-between gap-2">' +
              '<h4 class="text-xs font-semibold text-[#f2f0ec] truncate">' + escapeHtml(item.name) + "</h4>" +
              '<button type="button" data-cart-remove="' + idx + '" class="text-[11px] text-[#97948e] hover:text-red-400">✕</button>' +
              "</div>" +
              '<p class="text-[11px] text-[#97948e] mt-0.5">Size: ' + escapeHtml(item.size) + " · " + formatKES(item.price) + "</p>" +
              "</div>" +
              '<div class="flex items-center justify-between mt-2">' +
              '<div class="flex items-center gap-2 bg-white/5 rounded-full px-2 py-0.5 border border-white/10">' +
              '<button type="button" data-cart-dec="' + idx + '" class="text-xs px-1 text-[#f2f0ec]">−</button>' +
              '<span class="text-xs font-medium min-w-[16px] text-center">' + item.qty + "</span>" +
              '<button type="button" data-cart-inc="' + idx + '" class="text-xs px-1 text-[#f2f0ec]">+</button>' +
              "</div>" +
              '<span class="text-xs font-semibold text-[#f2f0ec]">' + formatKES(item.price * item.qty) + "</span>" +
              "</div>" +
              "</div>" +
              "</div>"
            );
          })
          .join("");
      }

      /* ==================== M-PESA CHECKOUT ==================== */
      function switchPaymentTab(tab) {
        const isPaystack = tab === "paystack";
        const psTab = document.getElementById("pay-tab-paystack");
        const manTab = document.getElementById("pay-tab-manual");
        const psForm = document.getElementById("paystack-checkout-step");
        const manForm = document.getElementById("mpesa-phone-step");
        if (!psTab || !manTab || !psForm || !manForm) return;
        psForm.classList.toggle("hidden", !isPaystack);
        manForm.classList.toggle("hidden", isPaystack);
        psTab.className = isPaystack
          ? "flex-1 py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-[0.1em] border border-[#43b02a] bg-[#43b02a]/20 text-[#43b02a] transition-colors"
          : "flex-1 py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-[0.1em] border border-white/15 text-[#97948e] hover:text-white transition-colors";
        manTab.className = !isPaystack
          ? "flex-1 py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-[0.1em] border border-amber-400 bg-amber-500/20 text-amber-300 transition-colors"
          : "flex-1 py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-[0.1em] border border-white/15 text-[#97948e] hover:text-white transition-colors";
      }

      let deliveryMap = null;
      let deliveryMarker = null;

      function setDeliveryPin(lat, lng, label) {
        const cleanLat = Number(lat);
        const cleanLng = Number(lng);
        if (Number.isNaN(cleanLat) || Number.isNaN(cleanLng)) return;
        state.deliveryPin = {
          lat: cleanLat,
          lng: cleanLng,
          label: label || (cleanLat.toFixed(5) + ", " + cleanLng.toFixed(5))
        };
        const statusEl = document.getElementById("delivery-pin-status");
        if (statusEl) {
          statusEl.innerHTML =
            '<span class="text-[#43b02a] font-semibold">Pinned:</span> ' +
            escapeHtml(state.deliveryPin.label) +
            ' <span class="text-slate-500">(' + cleanLat.toFixed(4) + ", " + cleanLng.toFixed(4) + ")</span>";
        }
        if (deliveryMap && window.L) {
          if (!deliveryMarker) {
            deliveryMarker = window.L.marker([cleanLat, cleanLng], { draggable: true }).addTo(deliveryMap);
            deliveryMarker.on("dragend", function () {
              const pos = deliveryMarker.getLatLng();
              setDeliveryPin(pos.lat, pos.lng, "Custom map pin");
              reverseGeocodeNairobi(pos.lat, pos.lng);
            });
          } else {
            deliveryMarker.setLatLng([cleanLat, cleanLng]);
          }
          deliveryMap.setView([cleanLat, cleanLng], Math.max(deliveryMap.getZoom(), 15));
        }
      }

      async function reverseGeocodeNairobi(lat, lng) {
        try {
          const r = await fetch(
            "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=" +
              encodeURIComponent(lat) +
              "&lon=" +
              encodeURIComponent(lng)
          );
          if (!r.ok) return;
          const data = await r.json();
          const addr = data && data.address;
          const shortName = addr
            ? [addr.road || addr.neighbourhood || addr.suburb, addr.suburb || addr.city_district || addr.city]
                .filter(Boolean)
                .filter(function (v, i, a) { return a.indexOf(v) === i; })
                .join(", ")
            : (data && data.display_name ? data.display_name.split(",").slice(0, 2).join(", ") : "");
          if (shortName && state.deliveryPin) {
            state.deliveryPin.label = shortName;
            const statusEl = document.getElementById("delivery-pin-status");
            if (statusEl) {
              statusEl.innerHTML =
                '<span class="text-[#43b02a] font-semibold">Pinned:</span> ' +
                escapeHtml(shortName) +
                ' <span class="text-slate-500">(' + Number(lat).toFixed(4) + ", " + Number(lng).toFixed(4) + ")</span>";
            }
          }
        } catch (_e) {}
      }

      function updateModalDeliveryUI() {
        const isRider = state.deliveryMethod === "rider";
        const pBtn = document.getElementById("modal-delivery-pickup-btn");
        const rBtn = document.getElementById("modal-delivery-rider-btn");
        if (pBtn) {
          pBtn.className = !isRider
            ? "px-3 py-2 rounded-xl border text-left text-[11px] transition-colors border-[#43b02a] bg-[#43b02a]/15 text-[#f2f0ec]"
            : "px-3 py-2 rounded-xl border text-left text-[11px] transition-colors border-white/15 bg-[#131315] text-[#97948e] hover:text-white";
        }
        if (rBtn) {
          rBtn.className = isRider
            ? "px-3 py-2 rounded-xl border text-left text-[11px] transition-colors border-[#43b02a] bg-[#43b02a]/15 text-[#f2f0ec]"
            : "px-3 py-2 rounded-xl border text-left text-[11px] transition-colors border-white/15 bg-[#131315] text-[#97948e] hover:text-white";
        }
        const totals = getCartTotals();
        const formatted = formatKES(totals.total);
        const manAmt = document.getElementById("mpesa-amount-display");
        const psAmt = document.getElementById("paystack-amount-display");
        if (manAmt) manAmt.textContent = formatted;
        if (psAmt) psAmt.textContent = formatted;
      }

      function initDeliveryMap() {
        updateModalDeliveryUI();
        const isRider = state.deliveryMethod === "rider";
        const wrapper = document.getElementById("delivery-map-wrapper");
        const mapSec = document.getElementById("delivery-map-section");
        if (wrapper) wrapper.classList.remove("hidden");
        if (mapSec) mapSec.classList.toggle("hidden", !isRider);
        if (!isRider) return;

        const mapEl = document.getElementById("nairobi-delivery-map");
        if (!mapEl || !window.L) return;
        if (!deliveryMap) {
          const startLat = state.deliveryPin ? state.deliveryPin.lat : -1.286389;
          const startLng = state.deliveryPin ? state.deliveryPin.lng : 36.817223;
          deliveryMap = window.L.map(mapEl, { zoomControl: true }).setView([startLat, startLng], 13);
          window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap"
          }).addTo(deliveryMap);
          deliveryMap.on("click", function (ev) {
            setDeliveryPin(ev.latlng.lat, ev.latlng.lng, "Pinned location");
            reverseGeocodeNairobi(ev.latlng.lat, ev.latlng.lng);
          });
        }
        window.setTimeout(function () {
          if (deliveryMap) deliveryMap.invalidateSize();
        }, 160);
      }

      function getCheckoutLocationString() {
        if (state.deliveryMethod !== "rider") {
          return "Nairobi CBD Pickup";
        }
        const noteEl = document.getElementById("shared-delivery-note");
        const note = noteEl ? noteEl.value.trim() : "";
        if (state.deliveryPin) {
          const mapsUrl = "https://maps.google.com/?q=" + state.deliveryPin.lat.toFixed(6) + "," + state.deliveryPin.lng.toFixed(6);
          const place = [state.deliveryPin.label, note].filter(Boolean).join(" — ");
          return (place || "Nairobi Delivery Pin") + " | " + mapsUrl;
        }
        return note || "Nairobi Rider Delivery";
      }

      function setMpesaResultScreen(opts) {
        const badge = document.getElementById("mpesa-result-badge");
        const title = document.getElementById("mpesa-result-title");
        if (badge) {
          badge.textContent = opts.verified ? "✓" : "⏳";
          badge.className = opts.verified
            ? "w-12 h-12 rounded-full bg-[#43b02a]/20 border border-[#43b02a] text-[#43b02a] mx-auto flex items-center justify-center text-xl font-bold"
            : "w-12 h-12 rounded-full bg-amber-500/20 border border-amber-400 text-amber-300 mx-auto flex items-center justify-center text-xl font-bold";
        }
        if (title) {
          title.textContent = opts.verified ? "Payment Verified!" : "Pending M-Pesa Verification";
        }
        document.getElementById("receipt-code").textContent = opts.code;
        document.getElementById("receipt-phone").textContent = opts.phone;
        document.getElementById("receipt-amount").textContent = formatKES(opts.total);
        document.getElementById("mpesa-receipt-msg").textContent = opts.message;
        document.getElementById("mpesa-whatsapp-confirm-link").href = opts.waHref;
        const tabs = document.getElementById("mpesa-method-tabs");
        if (tabs) tabs.classList.add("hidden");
        const mapWrap = document.getElementById("delivery-map-wrapper");
        if (mapWrap) mapWrap.classList.add("hidden");
        const psForm = document.getElementById("paystack-checkout-step");
        if (psForm) psForm.classList.add("hidden");
        document.getElementById("mpesa-phone-step").classList.add("hidden");
        document.getElementById("mpesa-success-step").classList.remove("hidden");
      }

      function openMpesaModal() {
        const totals = getCartTotals();
        if (totals.total <= 0) return;
        const formatted = formatKES(totals.total);
        document.getElementById("mpesa-amount-display").textContent = formatted;
        const psAmt = document.getElementById("paystack-amount-display");
        if (psAmt) psAmt.textContent = formatted;
        if (state.user && state.user.phone) {
          if (!document.getElementById("mpesa-phone-input").value) {
            document.getElementById("mpesa-phone-input").value = state.user.phone;
          }
          const psPhone = document.getElementById("paystack-phone-input");
          if (psPhone && !psPhone.value) psPhone.value = state.user.phone;
        }
        if (state.user && state.user.email) {
          const psEmail = document.getElementById("paystack-email-input");
          if (psEmail && !psEmail.value) psEmail.value = state.user.email;
        }
        const tabs = document.getElementById("mpesa-method-tabs");
        if (tabs) tabs.classList.remove("hidden");
        switchPaymentTab("paystack");
        document.getElementById("mpesa-success-step").classList.add("hidden");
        document.getElementById("mpesa-phone-error").classList.add("hidden");
        document.getElementById("mpesa-code-error").classList.add("hidden");
        const psErr = document.getElementById("paystack-status-error");
        if (psErr) psErr.classList.add("hidden");
        const psPhoneErr = document.getElementById("paystack-phone-error");
        if (psPhoneErr) psPhoneErr.classList.add("hidden");
        document.getElementById("mpesa-code-input").value = "";
        document.getElementById("cart-drawer-backdrop").classList.add("hidden");
        document.getElementById("mpesa-modal").classList.remove("hidden");
        initDeliveryMap();
      }

      function normalizeKenyanPhone(raw) {
        const digits = raw.replace(/\D/g, "");
        if (/^0[71]\d{8}$/.test(digits)) {
          return "254" + digits.slice(1);
        }
        if (/^254[71]\d{8}$/.test(digits)) {
          return digits;
        }
        return null;
      }

      function generateReceiptCode() {
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let code = "TK";
        for (let i = 0; i < 8; i++) {
          code += chars[Math.floor(Math.random() * chars.length)];
        }
        return code;
      }

      /* ==================== SELLER PORTAL ==================== */
      function renderSellerDashboard() {
        document.getElementById("seller-welcome-title").textContent = state.sellerShopName;
        document.getElementById("stat-listings").textContent = String(state.products.length);
        document.getElementById("tab-inv-count").textContent = String(state.products.length);
        document.getElementById("tab-orders-count").textContent = String(state.orders.length);

        const totalRev = state.orders.reduce(function (sum, o) { return sum + Number(o.total || 0); }, 0);
        document.getElementById("stat-revenue").textContent = formatKES(totalRev);
        document.getElementById("stat-orders").textContent = String(state.orders.length);

        // Render Bulk Queue if in upload tab
        renderBulkQueue();

        // Render Filtered & Sorted Inventory
        const invList = document.getElementById("seller-inventory-list");
        const filteredInv = getFilteredSellerInventory();
        document.getElementById("inv-match-count").textContent =
          "Showing " + filteredInv.length + " of " + state.products.length;
        document.getElementById("inv-selected-count").textContent =
          state.invSelected.length + " selected";

        if (filteredInv.length === 0) {
          invList.innerHTML =
            '<div class="rounded-xl border p-8 text-center text-xs text-slate-500">No clothes match your search or filter.</div>';
        } else {
          invList.innerHTML = filteredInv
            .map(function (p) {
              const checked = state.invSelected.indexOf(p.id) >= 0;
              return (
                '<div class="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3">' +
                '<div class="flex items-center gap-3 min-w-0">' +
                '<input type="checkbox" data-inv-select="' + p.id + '" ' + (checked ? "checked" : "") + ' class="rounded border-slate-400 cursor-pointer" />' +
                '<img src="' + p.image + '" alt="' + escapeHtml(p.name) + '" class="w-12 h-16 rounded-lg object-cover bg-[#131315]" />' +
                '<div class="min-w-0">' +
                '<h4 class="text-sm font-semibold truncate">' + escapeHtml(p.name) + "</h4>" +
                '<p class="text-[11px] text-slate-500">' + escapeHtml(p.category) + " · Sizes: " + p.sizes.join(", ") + "</p>" +
                "</div>" +
                "</div>" +
                '<div class="flex items-center gap-2.5 flex-wrap">' +
                '<select data-inv-cat="' + p.id + '" aria-label="Change category" class="border rounded-lg px-2 py-1 text-xs">' +
                ALL_CATEGORIES.map(function (c) {
                  return '<option value="' + escapeHtml(c) + '" ' + (p.category === c ? "selected" : "") + ">" + escapeHtml(c) + "</option>";
                }).join("") +
                "</select>" +
                '<div class="flex items-center gap-1">' +
                '<span class="text-[11px] text-slate-500">KSh</span>' +
                '<input type="number" data-inv-price="' + p.id + '" value="' + p.price + '" step="50" min="100" class="w-24 border rounded-lg px-2 py-1 text-xs" />' +
                "</div>" +
                '<div class="flex items-center gap-1.5 border border-slate-300 rounded-lg px-2 py-1 bg-slate-50">' +
                '<button type="button" data-inv-stock-dec="' + p.id + '" class="text-xs px-1 font-bold text-slate-600 hover:text-black">−</button>' +
                '<span class="text-xs font-semibold min-w-[44px] text-center ' + (p.stock <= 0 ? "text-red-600" : p.stock <= 3 ? "text-amber-600" : "text-slate-800") + '">' + (p.stock > 0 ? p.stock + " left" : "Out") + "</span>" +
                '<button type="button" data-inv-stock-inc="' + p.id + '" class="text-xs px-1 font-bold text-slate-600 hover:text-black">+</button>' +
                "</div>" +
                '<button type="button" data-inv-clone="' + p.id + '" class="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">Clone</button>' +
                '<button type="button" data-inv-delete="' + p.id + '" class="px-2.5 py-1 rounded-lg border border-red-300 text-[11px] font-semibold text-red-600 hover:bg-red-50">Remove</button>' +
                "</div>" +
                "</div>"
              );
            })
            .join("");
        }

        // Render Orders with clear 4-stage pipeline + summary counters
        const STAGES = [
          { key: "Pending", label: "Needs Check", badge: "1. Ordered · Check Payment", badgeCls: "bg-amber-500/20 text-amber-300 border-amber-400/40", stepCls: "bg-amber-500/25 text-amber-200 border-amber-400/50", hint: "Next step: Confirm M-Pesa SMS on 0718 324 298 (or Paystack), then tap Confirm Paid.", nextKey: "Paid", nextLabel: "✓ Confirm Paid →", nextBtnCls: "bg-emerald-600 hover:bg-emerald-500 text-white" },
          { key: "Paid", label: "Paid", badge: "2. Paid · Ready to Pack", badgeCls: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40", stepCls: "bg-emerald-500/25 text-emerald-200 border-emerald-400/50", hint: "Next step: Pack the clothes and tap Mark Packed.", nextKey: "Packed", nextLabel: "Mark Packed →", nextBtnCls: "bg-purple-600 hover:bg-purple-500 text-white" },
          { key: "Packed", label: "Packed", badge: "3. Packed · Ready for Rider", badgeCls: "bg-purple-500/20 text-purple-300 border-purple-400/40", stepCls: "bg-purple-500/25 text-purple-200 border-purple-400/50", hint: "Next step: Hand to rider or buyer at CBD, then tap Mark Dispatched.", nextKey: "Dispatched", nextLabel: "Mark Dispatched →", nextBtnCls: "bg-sky-600 hover:bg-sky-500 text-white" },
          { key: "Dispatched", label: "Dispatched", badge: "4. Dispatched · Done", badgeCls: "bg-sky-500/20 text-sky-300 border-sky-400/40", stepCls: "bg-sky-500/25 text-sky-200 border-sky-400/50", hint: "Order complete.", nextKey: null, nextLabel: "✓ Completed", nextBtnCls: "bg-white/10 text-slate-300 cursor-default" }
        ];

        const counts = { All: 0, Pending: 0, Paid: 0, Packed: 0, Dispatched: 0, Failed: 0 };
        state.orders.forEach(function (o) {
          const st = o.status || "Pending";
          if (counts[st] !== undefined) counts[st] += 1;
          else counts.Pending += 1;
          if (st !== "Failed") counts.All += 1;
        });

        const statP = document.getElementById("ord-stat-pending");
        const statPd = document.getElementById("ord-stat-paid");
        const statPk = document.getElementById("ord-stat-packed");
        const statD = document.getElementById("ord-stat-dispatched");
        if (statP) statP.textContent = String(counts.Pending);
        if (statPd) statPd.textContent = String(counts.Paid);
        if (statPk) statPk.textContent = String(counts.Packed);
        if (statD) statD.textContent = String(counts.Dispatched);

        document.querySelectorAll("#seller-order-filters .order-filter-btn").forEach(function (btn) {
          const f = btn.dataset.orderFilter;
          const cntEl = btn.querySelector("[data-count]");
          if (cntEl && counts[f] !== undefined) cntEl.textContent = String(counts[f]);
          const isActive = state.orderFilter === f;
          btn.classList.toggle("ring-2", isActive);
          btn.classList.toggle("ring-white/80", isActive);
          btn.classList.toggle("opacity-70", !isActive);
        });

        const filteredOrders = state.orderFilter === "All"
          ? state.orders.filter(function (o) { return (o.status || "Pending") !== "Failed"; })
          : state.orders.filter(function (o) {
              return (o.status || "Pending") === state.orderFilter;
            });

        const ordList = document.getElementById("seller-orders-list");
        if (filteredOrders.length === 0) {
          ordList.innerHTML =
            '<div class="bg-[#171a22] border border-white/10 rounded-xl p-8 text-center space-y-2">' +
              '<p class="text-sm font-semibold text-white">' +
                (state.orders.length === 0 ? "No customer orders yet" : "No orders in this filter") +
              "</p>" +
              '<p class="text-xs text-slate-400">' +
                (state.orders.length === 0
                  ? "When a buyer pays via Paystack Instant M-Pesa or Send Money, their order will appear right here."
                  : "Click \"All Active\" above to view your other orders.") +
              "</p>" +
            "</div>";
        } else {
          ordList.innerHTML = filteredOrders
            .map(function (o) {
              const itemsText = (Array.isArray(o.items) ? o.items : [])
                .map(function (i) { return i.qty + "× " + i.name + " (Size " + i.size + ")"; })
                .join(", ") || "Order items";
              const stageIdx = Math.max(0, STAGES.findIndex(function (s) { return s.key === o.status; }));
              const stage = STAGES[stageIdx] || STAGES[0];
              const isPaystack = String(o.receipt || "").toUpperCase().startsWith("OFFCUT-") || String(o.receipt || "").toUpperCase().startsWith("PAYSTACK");
              const payMethodBadge = isPaystack
                ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#43b02a]/20 text-[#43b02a] border border-[#43b02a]/40">⚡ Paystack Auto-Verified</span>'
                : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-slate-200 border border-white/15">📱 Manual Send Money</span>';

              const cleanPhone = String(o.phone || "").replace(/[^0-9]/g, "");
              const waPhone = cleanPhone.startsWith("0") ? "254" + cleanPhone.slice(1) : (cleanPhone.startsWith("254") ? cleanPhone : "254" + cleanPhone);
              const waMsg =
                stage.key === "Pending"
                  ? "Hi! We received your Offcut Nairobi order (" + o.receipt + "). Checking your M-Pesa payment now."
                  : stage.key === "Paid"
                    ? "Hi! Your M-Pesa payment for Offcut Nairobi order (" + o.receipt + ") is confirmed. We are packing your order now!"
                    : stage.key === "Packed"
                      ? "Hi! Your Offcut Nairobi order (" + o.receipt + ") is packed and ready for " + o.delivery + "."
                      : "Hi! Your Offcut Nairobi order (" + o.receipt + ") has been dispatched. Thank you for shopping with us!";
              const waHref = "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(waMsg);

              const stepsHtml = STAGES.map(function (s, idx) {
                const isDoneOrCurrent = idx <= stageIdx;
                const isCurrent = idx === stageIdx;
                const cls = isDoneOrCurrent
                  ? s.stepCls + (isCurrent ? " font-bold ring-1 ring-white/40" : " opacity-85")
                  : "bg-white/[0.03] text-slate-500 border-white/10 hover:text-slate-200 hover:border-white/25";
                return (
                  '<button type="button" data-set-order-status="' + escapeHtml(o.id) + '" data-status="' + s.key + '" class="flex-1 min-w-[78px] px-2 py-1.5 rounded-lg border text-[10px] uppercase tracking-[0.08em] text-center transition-colors ' + cls + '">' +
                  (idx < stageIdx ? "✓ " : (idx + 1) + ". ") + s.label +
                  "</button>"
                );
              }).join("");

              const isRejected = o.status === "Failed";
              const rejectBtnHtml = !isRejected && o.status === "Pending"
                ? '<button type="button" data-reject-order="' + escapeHtml(o.id) + '" class="px-3 py-1.5 rounded-full text-[11px] font-bold border border-red-400/40 text-red-300 hover:bg-red-500/20 transition-colors">✕ Reject / Fake</button>'
                : "";
              const nextActionHtml = isRejected
                ? '<span class="px-3.5 py-1.5 rounded-full text-[11px] font-bold bg-red-500/15 text-red-300 border border-red-400/30">✕ Rejected / Unverified</span>'
                : (stage.nextKey
                    ? '<div class="flex items-center gap-2">' + rejectBtnHtml + '<button type="button" data-advance-order="' + escapeHtml(o.id) + '" data-next-status="' + stage.nextKey + '" class="px-4 py-1.5 rounded-full text-[11px] font-bold transition-colors ' + stage.nextBtnCls + '">' + stage.nextLabel + "</button></div>"
                    : '<span class="px-3.5 py-1.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-300 border border-sky-400/30">✓ Completed</span>');

              const locParts = String(o.location || "").split(" | ");
              const cleanLocText = locParts[0] || "Nairobi CBD";
              const mapsLink = locParts.find(function (part) { return part.trim().startsWith("https://maps.google.com/"); }) || "";
              const mapsBtnHtml = mapsLink
                ? '<a href="' + escapeHtml(mapsLink.trim()) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border border-sky-400/40 text-sky-300 hover:bg-sky-500/15 transition-colors">📍 Open in Google Maps</a>'
                : "";

              return (
                '<div class="bg-[#171a22] border border-white/15 rounded-xl p-4 space-y-3">' +
                  '<div class="flex flex-wrap items-start justify-between gap-3">' +
                    '<div class="space-y-1.5 min-w-0">' +
                      '<div class="flex items-center gap-2 flex-wrap">' +
                        '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.1em] border ' + (isRejected ? "bg-red-500/20 text-red-300 border-red-400/40" : stage.badgeCls) + '">' + (isRejected ? "Rejected · Fake/Unpaid" : stage.badge) + "</span>" +
                        payMethodBadge +
                        '<span class="text-[11px] text-[#94a3b8]">' + escapeHtml(o.time) + "</span>" +
                      "</div>" +
                      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs pt-1">' +
                        '<p class="text-slate-300"><span class="text-slate-500">Items:</span> <strong class="text-white">' + escapeHtml(itemsText) + "</strong></p>" +
                        '<p class="text-slate-300"><span class="text-slate-500">Ref Code:</span> <span class="font-mono font-bold text-[#43b02a]">' + escapeHtml(o.receipt) + "</span></p>" +
                        '<p class="text-slate-300"><span class="text-slate-500">Buyer Phone:</span> ' + escapeHtml(o.phone || "Not provided") + "</p>" +
                        '<p class="text-slate-300"><span class="text-slate-500">Delivery:</span> ' + escapeHtml(o.delivery) + " — " + escapeHtml(cleanLocText) + "</p>" +
                      "</div>" +
                    "</div>" +
                    '<div class="text-right shrink-0">' +
                      '<p class="text-[10px] uppercase tracking-[0.12em] text-slate-400">Total</p>' +
                      '<span class="text-base font-bold text-[#f8fafc]">' + formatKES(o.total) + "</span>" +
                    "</div>" +
                  "</div>" +
                  '<p class="text-[11px] text-slate-400 bg-white/[0.03] border border-white/10 rounded-lg px-3 py-1.5">' + (isRejected ? "This order was rejected and hidden from active orders." : stage.hint) + "</p>" +
                  '<div class="flex flex-wrap items-center gap-1.5">' + stepsHtml + "</div>" +
                  '<div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">' +
                    '<div class="flex flex-wrap items-center gap-2">' +
                      '<a href="' + waHref + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border border-[#25D366]/40 text-[#25D366] hover:bg-[#25D366]/15 transition-colors">' +
                        "WhatsApp Buyer (" + stage.label + ")" +
                      "</a>" +
                      mapsBtnHtml +
                    "</div>" +
                    nextActionHtml +
                  "</div>" +
                "</div>"
              );
            })
            .join("");
        }
      }

      function getFilteredSellerInventory() {
        const q = state.invSearch.trim().toLowerCase();
        let list = state.products.filter(function (p) {
          const catOk = state.invCat === "All" || p.category === state.invCat;
          const statusOk =
            state.invStatus === "all" ||
            (state.invStatus === "instock" && p.stock > 0) ||
            (state.invStatus === "low" && p.stock > 0 && p.stock <= 3) ||
            (state.invStatus === "out" && p.stock <= 0);
          const qOk =
            !q ||
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            String(p.price).includes(q);
          return catOk && statusOk && qOk;
        });

        if (state.invSort === "price-asc") {
          list = list.slice().sort(function (a, b) { return a.price - b.price; });
        } else if (state.invSort === "price-desc") {
          list = list.slice().sort(function (a, b) { return b.price - a.price; });
        } else if (state.invSort === "stock-asc") {
          list = list.slice().sort(function (a, b) { return a.stock - b.stock; });
        }
        return list;
      }

      function guessGarmentFromFilename(filename) {
        const base = filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        const pretty = base
          ? base.replace(/\b\w/g, function (c) { return c.toUpperCase(); })
          : "New Streetwear Piece";
        const low = pretty.toLowerCase();
        let cat = document.getElementById("bulk-default-category").value || "Tees";
        if (low.includes("jean") || low.includes("denim")) cat = "Jeans";
        else if (low.includes("trouser") || low.includes("cargo") || low.includes("pant") || low.includes("jogger")) cat = "Trousers";
        else if (low.includes("short")) cat = "Shorts";
        else if (low.includes("dress") || low.includes("gown") || low.includes("skirt")) cat = "Dresses";
        else if (low.includes("shoe") || low.includes("sneaker") || low.includes("boot") || low.includes("loafer") || low.includes("slide")) cat = "Shoes";
        else if (low.includes("bag") || low.includes("tote") || low.includes("backpack") || low.includes("purse") || low.includes("crossbody")) cat = "Bags";
        else if (low.includes("cap") || low.includes("hat") || low.includes("beanie") || low.includes("bucket")) cat = "Caps & Hats";
        else if (low.includes("belt") || low.includes("chain") || low.includes("watch") || low.includes("ring") || low.includes("glass")) cat = "Accessories";
        else if (low.includes("hoodie") || low.includes("fleece") || low.includes("sweat")) cat = "Hoodies";
        else if (low.includes("jacket") || low.includes("varsity") || low.includes("coat") || low.includes("bomber")) cat = "Jackets";
        else if (low.includes("polo") || low.includes("button") || low.includes("flannel")) cat = "Shirts";
        else if (low.includes("tee") || low.includes("shirt")) cat = "Tees";
        return { name: pretty, category: cat };
      }

      function renderBulkQueue() {
        const list = document.getElementById("bulk-queue-list");
        const pubBtn = document.getElementById("bulk-publish-btn");
        if (!list || !pubBtn) return;
        pubBtn.textContent = "Publish All (" + state.bulkQueue.length + ")";
        pubBtn.disabled = state.bulkQueue.length === 0;

        if (state.bulkQueue.length === 0) {
          list.innerHTML =
            '<p class="text-xs text-slate-500 text-center py-6">No photos queued yet. Select multiple photos above or click <strong>Load 4-Item Demo Batch</strong>.</p>';
          return;
        }

        list.innerHTML = state.bulkQueue
          .map(function (item, idx) {
            return (
              '<div class="flex flex-wrap items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5">' +
              '<img src="' + item.image + '" alt="" class="w-11 h-14 rounded-lg object-cover bg-[#131315]" />' +
              '<input type="text" data-bq-name="' + idx + '" value="' + escapeHtml(item.name) + '" class="flex-1 min-w-[140px] border rounded-lg px-2.5 py-1.5 text-xs font-medium" />' +
              '<input type="number" data-bq-price="' + idx + '" value="' + item.price + '" step="50" min="100" class="w-24 border rounded-lg px-2 py-1.5 text-xs" />' +
              '<select data-bq-cat="' + idx + '" class="border rounded-lg px-2 py-1.5 text-xs">' +
              ALL_CATEGORIES
                .map(function (c) {
                  return '<option value="' + c + '" ' + (item.category === c ? "selected" : "") + ">" + c + "</option>";
                })
                .join("") +
              "</select>" +
              '<input type="number" data-bq-stock="' + idx + '" value="' + item.stock + '" min="1" max="99" class="w-16 border rounded-lg px-2 py-1.5 text-xs" />' +
              '<button type="button" data-bq-remove="' + idx + '" class="px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-50 rounded-lg">✕</button>' +
              "</div>"
            );
          })
          .join("");
      }

      function setUploadMode(mode) {
        state.uploadMode = mode;
        const isSingle = mode === "single";
        document.getElementById("single-upload-wrap").classList.toggle("hidden", !isSingle);
        document.getElementById("bulk-upload-wrap").classList.toggle("hidden", isSingle);
        document.getElementById("upload-mode-single-btn").className =
          "px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] " +
          (isSingle ? "bg-[#2563eb] text-white" : "text-slate-600 hover:text-[#0f172a]");
        document.getElementById("upload-mode-bulk-btn").className =
          "px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] " +
          (!isSingle ? "bg-[#2563eb] text-white" : "text-slate-600 hover:text-[#0f172a]");
        if (!isSingle) renderBulkQueue();
      }

      /* Client-Side Zero-Lag Image Compressor */
      function detectDominantColor(ctx, w, h) {
        try {
          const sx = Math.floor(w * 0.3);
          const sy = Math.floor(h * 0.3);
          const sw = Math.max(10, Math.floor(w * 0.4));
          const sh = Math.max(10, Math.floor(h * 0.4));
          const data = ctx.getImageData(sx, sy, sw, sh).data;
          let rSum = 0, gSum = 0, bSum = 0, count = 0;
          for (let i = 0; i < data.length; i += 16) {
            rSum += data[i];
            gSum += data[i + 1];
            bSum += data[i + 2];
            count += 1;
          }
          if (!count) return "Black";
          const r = rSum / count, g = gSum / count, b = bSum / count;
          const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
          const lum = (r + g + b) / 3;
          if (lum < 58) return "Black";
          if (maxC - minC < 22) {
            if (lum < 125) return "Charcoal";
            return "Sand";
          }
          if (r > g + 30 && r > b + 30) return "Crimson";
          if (g >= r && g > b + 15) return "Olive";
          if (r > 165 && g > 140 && b > 110) return "Sand";
          if (b > r + 20 && b > g + 10) return "Charcoal";
          return "Black";
        } catch (_e) {
          return "Black";
        }
      }

      function isCameraFilename(filename) {
        const base = filename.replace(/\.[^.]+$/, "").trim();
        return /^(img|dsc|pxl|dcim|mvimg|whatsapp|screenshot|photo|image|vid)[ _-]*\d/i.test(base) ||
               /^whatsapp\s+image/i.test(base) ||
               /^[0-9_-]{5,}$/.test(base) ||
               base.length < 3;
      }

      function singularCategory(cat) {
        const map = {
          "Tees": "Tee", "Hoodies": "Hoodie", "Jackets": "Jacket", "Jeans": "Jeans",
          "Trousers": "Trousers", "Shorts": "Shorts", "Shirts": "Shirt", "Dresses": "Dress",
          "Shoes": "Shoes", "Bags": "Bag", "Caps & Hats": "Cap", "Accessories": "Accessory", "New Drops": "Drop Piece"
        };
        return map[cat] || cat;
      }

      function compressUploadedImage(file, callback) {
        const reader = new FileReader();
        reader.onload = function (ev) {
          const img = new Image();
          img.onload = function () {
            const maxDim = 640;
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w > h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#18181b";
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const detectedColor = detectDominantColor(ctx, w, h);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
            const approxBytes = Math.round((dataUrl.length * 3) / 4);
            callback(dataUrl, file.size, approxBytes, detectedColor);
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      }

      function escapeHtml(str) {
        return String(str || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      }

      /* ==================== VIEW SWITCHING ==================== */
      function setMode(mode) {
        state.mode = mode;
        const isBuyer = mode === "buyer";
        document.body.classList.toggle("seller-mode", !isBuyer);
        document.getElementById("seller-mode-banner").classList.toggle("hidden", isBuyer);
        document.getElementById("floating-whatsapp-btn").classList.toggle("hidden", !isBuyer);

        const modeTag = document.getElementById("header-mode-tag");
        const buyerTabs = document.getElementById("buyer-nav-tabs");
        if (buyerTabs) buyerTabs.classList.toggle("hidden", !isBuyer);
        if (isBuyer) {
          modeTag.classList.add("hidden");
        } else {
          modeTag.className = "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.16em] bg-[#2563eb] text-white";
          modeTag.textContent = "● Seller Mode";
        }

        document.getElementById("buyer-section").classList.toggle("hidden", !isBuyer);
        document.getElementById("seller-section").classList.toggle("hidden", isBuyer);
        if (isBuyer) {
          renderBuyerView();
        } else {
          document.getElementById("seller-auth-gate").classList.toggle("hidden", state.sellerUnlocked);
          document.getElementById("seller-dashboard").classList.toggle("hidden", !state.sellerUnlocked);
          if (state.sellerUnlocked) {
            renderSellerDashboard();
          } else {
            const pinEl = document.getElementById("seller-pin-input");
            if (pinEl) {
              pinEl.value = "";
              window.setTimeout(function () { pinEl.focus(); }, 60);
            }
          }
        }
      }

      function renderBuyerView() {
        syncCategoryUI();
        renderSpatialArc();
        renderGrid();
      }

      function setSellerTab(tab) {
        state.sellerTab = tab;
        ["upload", "inventory", "orders"].forEach(function (t) {
          const active = t === tab;
          document.getElementById("seller-panel-" + t).classList.toggle("hidden", !active);
          document.getElementById("tab-" + t + "-btn").className =
            "seller-tab px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.12em] " +
            (active ? "bg-[#2563eb] text-white" : "text-slate-600 hover:text-[#0f172a] bg-white border border-slate-300");
        });
        renderSellerDashboard();
      }

      /* ==================== EVENT LISTENERS ==================== */
      function updateAccountUI() {
        const icon = document.getElementById("account-avatar-icon");
        const label = document.getElementById("account-avatar-label");
        const btn = document.getElementById("open-account-btn");
        if (state.user) {
          icon.classList.add("hidden");
          label.classList.remove("hidden");
          label.textContent = state.user.email.charAt(0).toUpperCase();
          btn.className =
            "w-9 h-9 rounded-full flex items-center justify-center font-bold transition-colors " +
            (state.user.isSeller
              ? "bg-[#2563eb] text-white border border-blue-400"
              : "bg-[#f2f0ec] text-[#131315] border border-white");
          btn.title = state.user.email;
        } else {
          icon.classList.remove("hidden");
          label.classList.add("hidden");
          btn.className =
            "w-9 h-9 rounded-full border border-black/20 hover:border-black flex items-center justify-center text-[#141416] hover:bg-black/5 transition-colors";
          btn.title = "Login / Profile";
        }
      }

      function setAuthTab(tab) {
        const isSignIn = tab === "signin";
        document.getElementById("account-modal-title").textContent = isSignIn ? "Welcome Back" : "Create Account";
        document.getElementById("account-login-form").classList.toggle("hidden", !isSignIn);
        document.getElementById("account-signup-form").classList.toggle("hidden", isSignIn);
        document.getElementById("account-login-error").classList.add("hidden");
        document.getElementById("account-signup-error").classList.add("hidden");
        document.getElementById("auth-tab-signin").className =
          "py-1.5 rounded-full text-[11px] uppercase tracking-[0.12em] transition-colors " +
          (isSignIn ? "font-bold bg-white text-[#141416]" : "font-semibold text-slate-400 hover:text-white");
        document.getElementById("auth-tab-signup").className =
          "py-1.5 rounded-full text-[11px] uppercase tracking-[0.12em] transition-colors " +
          (!isSignIn ? "font-bold bg-white text-[#141416]" : "font-semibold text-slate-400 hover:text-white");
      }

      function renderBuyerProfileOrders() {
        const wrap = document.getElementById("buyer-orders-wrap");
        const list = document.getElementById("buyer-orders-list");
        if (!state.user || state.user.isSeller) {
          wrap.classList.add("hidden");
          return;
        }
        wrap.classList.remove("hidden");
        const myOrders = state.orders.filter(function (o) {
          return o.buyerEmail && o.buyerEmail.toLowerCase() === state.user.email.toLowerCase();
        });
        if (!myOrders.length) {
          list.innerHTML = '<p class="text-xs text-slate-500 bg-[#0d0f14] border border-white/10 rounded-xl p-3">No orders yet. Checkout with M-Pesa to see your receipts here.</p>';
          return;
        }
        list.innerHTML = myOrders
          .map(function (o) {
            return (
              '<div class="bg-[#0d0f14] border border-white/10 rounded-xl p-3 text-xs flex items-center justify-between gap-2">' +
              '<div class="min-w-0">' +
              '<p class="font-mono font-bold text-[#43b02a]">' + escapeHtml(o.receipt) + "</p>" +
              '<p class="text-slate-400 truncate mt-0.5">' + escapeHtml(o.items.map(function (i) { return i.qty + "× " + i.name; }).join(", ")) + "</p>" +
              "</div>" +
              '<div class="text-right shrink-0">' +
              '<p class="font-bold text-white">' + formatKES(o.total) + "</p>" +
              '<p class="text-[10px] text-slate-400">' + escapeHtml(o.status) + "</p>" +
              "</div>" +
              "</div>"
            );
          })
          .join("");
      }

      function openAccountModal() {
        const authWrap = document.getElementById("account-auth-wrap");
        const profilePanel = document.getElementById("account-profile-panel");
        document.getElementById("account-login-error").classList.add("hidden");
        document.getElementById("account-signup-error").classList.add("hidden");

        if (state.user) {
          document.getElementById("account-modal-title").textContent = "Your Profile";
          authWrap.classList.add("hidden");
          profilePanel.classList.remove("hidden");
          document.getElementById("profile-name-display").textContent = state.user.name || (state.user.isSeller ? "Store Owner" : "Offcut Member");
          document.getElementById("profile-email-display").textContent = state.user.email;
          document.getElementById("profile-role-badge").textContent = state.user.isSeller
            ? "Store Owner · Full Seller Access"
            : (state.user.phone ? "Buyer · " + state.user.phone : "Buyer Account");
          const pill = document.getElementById("profile-status-pill");
          pill.textContent = state.user.isSeller ? "Seller" : "Buyer";
          pill.className =
            "px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] shrink-0 " +
            (state.user.isSeller ? "bg-[#2563eb] text-white" : "bg-white/15 text-white");
          document.getElementById("profile-open-seller-btn").classList.toggle("hidden", !state.user.isSeller);
          document.getElementById("seller-pw-change-wrap").classList.toggle("hidden", !state.user.isSeller);
          renderBuyerProfileOrders();
        } else {
          authWrap.classList.remove("hidden");
          profilePanel.classList.add("hidden");
          setAuthTab("signin");
          document.getElementById("account-password-input").value = "";
        }
        document.getElementById("account-modal").classList.remove("hidden");
      }

      function bindEvents() {
        document.getElementById("brand-logo-btn").addEventListener("click", function () {
          setMode("buyer");
          window.scrollTo({ top: 0, behavior: "smooth" });
        });

        document.getElementById("open-account-btn").addEventListener("click", openAccountModal);
        document.getElementById("account-close-btn").addEventListener("click", function () {
          document.getElementById("account-modal").classList.add("hidden");
        });
        document.getElementById("account-modal").addEventListener("click", function (e) {
          if (e.target === e.currentTarget) {
            document.getElementById("account-modal").classList.add("hidden");
          }
        });

        document.getElementById("auth-tab-signin").addEventListener("click", function () { setAuthTab("signin"); });
        document.getElementById("auth-tab-signup").addEventListener("click", function () { setAuthTab("signup"); });

        document.getElementById("toggle-login-pw-btn").addEventListener("click", function (e) {
          const inp = document.getElementById("account-password-input");
          const isPw = inp.type === "password";
          inp.type = isPw ? "text" : "password";
          e.currentTarget.textContent = isPw ? "Hide" : "Show";
        });

        document.getElementById("account-login-form").addEventListener("submit", async function (e) {
          e.preventDefault();
          const email = document.getElementById("account-email-input").value.trim().toLowerCase();
          const pw = document.getElementById("account-password-input").value.trim();
          const err = document.getElementById("account-login-error");

          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            err.textContent = "Please enter a valid email address.";
            err.classList.remove("hidden");
            return;
          }

          // Production Supabase Auth sign-in (gives a real JWT so Seller uploads & edits sync to all phones!)
          if (isCloudConfigured && supabase) {
            const { data, error } = await supabase.auth.signInWithPassword({ email: email, password: pw });
            if (error || !data || !data.user) {
              err.textContent = (error && error.message) || "Invalid email or password.";
              err.classList.remove("hidden");
              return;
            }
            const isSeller = email === SELLER_EMAIL;
            const meta = data.user.user_metadata || {};
            state.user = {
              name: meta.full_name || (isSeller ? "Joshua (Seller)" : email.split("@")[0]),
              email: email,
              phone: meta.phone || (isSeller ? "0718324298" : ""),
              isSeller: isSeller
            };
            state.sellerUnlocked = isSeller;
            err.classList.add("hidden");
            persistState();
            updateAccountUI();
            document.getElementById("account-modal").classList.add("hidden");
            setMode(isSeller ? "seller" : "buyer");
            showToast(isSeller ? "Signed in to Cloud — Seller Mode unlocked!" : "Signed in as " + state.user.name, "mpesa");
            syncFromSupabase();

            return;
          }

          // Local fallback when Supabase env vars are not set
          if (email === SELLER_EMAIL) {
            if (pw !== state.sellerPassword) {
              err.textContent = "Incorrect password. Please try again.";
              err.classList.remove("hidden");
              return;
            }
            state.user = { name: "Joshua (Seller)", email: email, phone: "0718324298", isSeller: true };
            state.sellerUnlocked = true;
            err.classList.add("hidden");
            persistState();
            updateAccountUI();
            document.getElementById("account-modal").classList.add("hidden");
            setMode("seller");
            showToast("Welcome back — Seller Mode unlocked.");
            return;
          }

          const existing = state.accounts.find(function (a) { return a.email === email; });
          if (existing) {
            if (existing.password !== pw) {
              err.textContent = "Incorrect password for this account.";
              err.classList.remove("hidden");
              return;
            }
            state.user = { name: existing.name, email: existing.email, phone: existing.phone || "", isSeller: false };
          } else {
            if (pw.length < 4) {
              err.textContent = "Password must be at least 4 characters.";
              err.classList.remove("hidden");
              return;
            }
            const autoName = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
            const newAcc = { name: autoName, email: email, phone: "", password: pw };
            state.accounts.push(newAcc);
            state.user = { name: newAcc.name, email: newAcc.email, phone: "", isSeller: false };
          }

          state.sellerUnlocked = false;
          err.classList.add("hidden");
          persistState();
          updateAccountUI();
          document.getElementById("account-modal").classList.add("hidden");
          setMode("buyer");
          showToast("Signed in as " + state.user.name);
        });

        document.getElementById("account-signup-form").addEventListener("submit", async function (e) {
          e.preventDefault();
          const name = document.getElementById("signup-name-input").value.trim();
          const email = document.getElementById("signup-email-input").value.trim().toLowerCase();
          const phone = document.getElementById("signup-phone-input").value.trim();
          const pw = document.getElementById("signup-password-input").value.trim();
          const err = document.getElementById("account-signup-error");

          if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            err.textContent = "Please enter your name and a valid email address.";
            err.classList.remove("hidden");
            return;
          }
          if (email === SELLER_EMAIL) {
            err.textContent = "This email is already registered. Please use Sign In.";
            err.classList.remove("hidden");
            return;
          }
          if (state.accounts.some(function (a) { return a.email === email; })) {
            err.textContent = "An account with this email already exists. Switch to Sign In.";
            err.classList.remove("hidden");
            return;
          }
          if (pw.length < 4) {
            err.textContent = "Password must be at least 4 characters.";
            err.classList.remove("hidden");
            return;
          }

          if (isCloudConfigured && supabase) {
            const { error: signUpErr } = await supabase.auth.signUp({
              email: email,
              password: pw,
              options: { data: { full_name: name, phone: phone } }
            });
            if (signUpErr) {
              err.textContent = signUpErr.message || "Could not create account.";
              err.classList.remove("hidden");
              return;
            }
          }
          const newAcc = { name: name, email: email, phone: phone, password: pw };
          state.accounts.push(newAcc);
          state.user = { name: name, email: email, phone: phone, isSeller: false };
          state.sellerUnlocked = false;
          err.classList.add("hidden");
          persistState();
          updateAccountUI();
          e.target.reset();
          document.getElementById("account-modal").classList.add("hidden");
          setMode("buyer");
          showToast("Welcome to Offcut, " + name + "!");
        });

        document.getElementById("seller-save-pw-btn").addEventListener("click", function () {
          const inp = document.getElementById("seller-new-pw-input");
          const nextPw = inp.value.trim();
          if (nextPw.length < 4) {
            showToast("Password must be at least 4 characters.");
            return;
          }
          state.sellerPassword = nextPw;
          inp.value = "";
          persistState();
          showToast("Seller password updated!");
        });

        document.getElementById("profile-open-seller-btn").addEventListener("click", function () {
          if (state.user && state.user.isSeller) {
            state.sellerUnlocked = true;
            document.getElementById("account-modal").classList.add("hidden");
            setMode("seller");
          }
        });

        document.getElementById("account-logout-btn").addEventListener("click", async function () {
          if (isCloudConfigured && supabase) {
            try { await supabase.auth.signOut(); } catch (_e) {}
          }
          state.user = null;
          state.sellerUnlocked = false;
          persistState();
          updateAccountUI();
          document.getElementById("account-modal").classList.add("hidden");
          setMode("buyer");
          showToast("Signed out.");
        });

        document.getElementById("seller-gate-back-btn").addEventListener("click", function () {
          setMode("buyer");
        });
        document.getElementById("banner-exit-seller-btn").addEventListener("click", function () {
          setMode("buyer");
        });





        document.getElementById("buyer-search-input").addEventListener("input", function (e) {
          state.search = e.target.value;
          state.hoveredIdx = 0;
          renderBuyerView();
        });

        document.getElementById("grid-sort-select").addEventListener("change", function (e) {
          state.sort = e.target.value;
          renderGrid();
        });



        // Grid delegation
        document.getElementById("product-grid").addEventListener("click", function (e) {
          const openBtn = e.target.closest("[data-open-id]");
          if (openBtn) {
            openDetailModal(openBtn.dataset.openId);
            return;
          }
          const addBtn = e.target.closest("[data-quick-add]");
          if (addBtn) {
            addToCart(addBtn.dataset.quickAdd);
          }
        });

        // Detail modal
        document.getElementById("detail-close-btn").addEventListener("click", closeDetailModal);
        document.getElementById("detail-modal").addEventListener("click", function (e) {
          if (e.target === e.currentTarget) closeDetailModal();
        });
        document.getElementById("detail-prev-btn").addEventListener("click", function () { stepDetailModal(-1); });
        document.getElementById("detail-next-btn").addEventListener("click", function () { stepDetailModal(1); });
        document.getElementById("detail-front-btn").addEventListener("click", function () {
          const p = state.products.find(function (x) { return x.id === state.detailProductId; });
          if (!p) return;
          state.detailAngle = "front";
          document.getElementById("detail-img").src = p.image;
          updateDetailAngleUI();
        });
        document.getElementById("detail-back-btn").addEventListener("click", function () {
          const p = state.products.find(function (x) { return x.id === state.detailProductId; });
          if (!p || !p.backImage) return;
          state.detailAngle = "back";
          document.getElementById("detail-img").src = p.backImage;
          updateDetailAngleUI();
        });
        document.getElementById("detail-sizes").addEventListener("click", function (e) {
          const btn = e.target.closest("[data-select-size]");
          if (!btn) return;
          state.selectedSize = btn.dataset.selectSize;
          const product = state.products.find(function (p) { return p.id === state.detailProductId; });
          if (product) renderDetailSizes(product.sizes);
        });
        document.getElementById("detail-add-cart-btn").addEventListener("click", function () {
          if (state.detailProductId && addToCart(state.detailProductId, state.selectedSize)) {
            closeDetailModal();
          }
        });
        document.getElementById("detail-buy-mpesa-btn").addEventListener("click", function () {
          if (state.detailProductId && addToCart(state.detailProductId, state.selectedSize)) {
            closeDetailModal();
            openMpesaModal();
          }
        });

        // Cart drawer
        document.getElementById("open-cart-btn").addEventListener("click", function () {
          renderCart();
          document.getElementById("cart-drawer-backdrop").classList.remove("hidden");
        });
        document.getElementById("close-cart-btn").addEventListener("click", function () {
          document.getElementById("cart-drawer-backdrop").classList.add("hidden");
        });
        document.getElementById("cart-drawer-backdrop").addEventListener("click", function (e) {
          if (e.target === e.currentTarget) {
            document.getElementById("cart-drawer-backdrop").classList.add("hidden");
          }
        });
        document.getElementById("cart-items-list").addEventListener("click", function (e) {
          const dec = e.target.closest("[data-cart-dec]");
          const inc = e.target.closest("[data-cart-inc]");
          const rem = e.target.closest("[data-cart-remove]");
          if (dec) {
            const idx = Number(dec.dataset.cartDec);
            if (state.cart[idx].qty > 1) state.cart[idx].qty -= 1;
            else state.cart.splice(idx, 1);
            persistState();
            renderCart();
          } else if (inc) {
            const idx = Number(inc.dataset.cartInc);
            const item = state.cart[idx];
            const prod = state.products.find(function (p) { return p.id === item.productId; });
            if (prod && item.qty < prod.stock) {
              item.qty += 1;
              persistState();
              renderCart();
            } else {
              showToast("Reached max available stock.");
            }
          } else if (rem) {
            state.cart.splice(Number(rem.dataset.cartRemove), 1);
            persistState();
            renderCart();
          }
        });

        document.getElementById("delivery-pickup-btn").addEventListener("click", function () {
          state.deliveryMethod = "pickup";
          document.getElementById("delivery-pickup-btn").className =
            "px-3 py-2 rounded-xl border text-left text-[11px] transition-colors border-[#f2f0ec] bg-white/10 text-[#f2f0ec]";
          document.getElementById("delivery-rider-btn").className =
            "px-3 py-2 rounded-xl border text-left text-[11px] transition-colors border-white/15 bg-transparent text-[#97948e]";
          renderCart();
        });
        document.getElementById("delivery-rider-btn").addEventListener("click", function () {
          state.deliveryMethod = "rider";
          document.getElementById("delivery-rider-btn").className =
            "px-3 py-2 rounded-xl border text-left text-[11px] transition-colors border-[#f2f0ec] bg-white/10 text-[#f2f0ec]";
          document.getElementById("delivery-pickup-btn").className =
            "px-3 py-2 rounded-xl border text-left text-[11px] transition-colors border-white/15 bg-transparent text-[#97948e]";
          renderCart();
        });
        document.getElementById("checkout-mpesa-btn").addEventListener("click", openMpesaModal);

        // M-Pesa Send Money Modal (0718 324 298 + Cloud Order Save + WhatsApp Notification)
        document.getElementById("mpesa-close-btn").addEventListener("click", function () {
          document.getElementById("mpesa-modal").classList.add("hidden");
        });

        document.getElementById("mpesa-copy-num-btn").addEventListener("click", function (e) {
          const num = "0718324298";
          const btn = e.currentTarget;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(num).catch(function () {});
          } else {
            const ta = document.createElement("textarea");
            ta.value = num;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand("copy"); } catch (_e) {}
            ta.remove();
          }
          btn.textContent = "Copied!";
          showToast("Copied M-Pesa number: 0718 324 298", "mpesa");
          window.setTimeout(function () { btn.textContent = "Copy Number"; }, 2000);
        });

        // Payment method tab switcher
        const payTabPs = document.getElementById("pay-tab-paystack");
        const payTabMan = document.getElementById("pay-tab-manual");
        if (payTabPs) payTabPs.addEventListener("click", function () { switchPaymentTab("paystack"); });
        if (payTabMan) payTabMan.addEventListener("click", function () { switchPaymentTab("manual"); });

        // Checkout Modal Delivery Switcher (CBD Pickup vs Nairobi Rider + Map)
        const modalPickupBtn = document.getElementById("modal-delivery-pickup-btn");
        const modalRiderBtn = document.getElementById("modal-delivery-rider-btn");
        if (modalPickupBtn) {
          modalPickupBtn.addEventListener("click", function () {
            state.deliveryMethod = "pickup";
            renderCart();
            initDeliveryMap();
          });
        }
        if (modalRiderBtn) {
          modalRiderBtn.addEventListener("click", function () {
            state.deliveryMethod = "rider";
            renderCart();
            initDeliveryMap();
          });
        }

        // Nairobi Map Picker: GPS button & Landmark Search
        const gpsBtn = document.getElementById("map-use-gps-btn");
        if (gpsBtn) {
          gpsBtn.addEventListener("click", function () {
            if (!navigator.geolocation) {
              showToast("GPS not supported on this browser — tap the map instead.");
              return;
            }
            gpsBtn.textContent = "Locating...";
            navigator.geolocation.getCurrentPosition(
              function (pos) {
                gpsBtn.textContent = "Use My Location";
                setDeliveryPin(pos.coords.latitude, pos.coords.longitude, "My Current Location");
                reverseGeocodeNairobi(pos.coords.latitude, pos.coords.longitude);
                showToast("Delivery pin dropped at your location!", "mpesa");
              },
              function () {
                gpsBtn.textContent = "Use My Location";
                showToast("Location permission denied — tap the map or search your estate.");
              },
              { enableHighAccuracy: true, timeout: 10000 }
            );
          });
        }

        async function runNairobiMapSearch() {
          const qInput = document.getElementById("map-search-input");
          const q = qInput ? qInput.value.trim() : "";
          if (!q) return;
          const searchBtn = document.getElementById("map-search-btn");
          if (searchBtn) searchBtn.textContent = "...";
          try {
            const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ke&q=" + encodeURIComponent(q + ", Nairobi, Kenya");
            const r = await fetch(url);
            const results = await r.json();
            if (Array.isArray(results) && results.length > 0) {
              const hit = results[0];
              const label = hit.display_name ? hit.display_name.split(",").slice(0, 2).join(", ") : q;
              setDeliveryPin(hit.lat, hit.lon, label);
              showToast("Pinned: " + label, "mpesa");
            } else {
              showToast("Location not found — try another Nairobi landmark or tap the map.");
            }
          } catch (_e) {
            showToast("Search unavailable — tap directly on the map to drop your pin.");
          } finally {
            if (searchBtn) searchBtn.textContent = "Find";
          }
        }

        const mapSearchBtn = document.getElementById("map-search-btn");
        const mapSearchInput = document.getElementById("map-search-input");
        if (mapSearchBtn) mapSearchBtn.addEventListener("click", runNairobiMapSearch);
        if (mapSearchInput) {
          mapSearchInput.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
              e.preventDefault();
              runNairobiMapSearch();
            }
          });
        }

        // Option 2: Instant M-Pesa STK Push via Paystack
        const paystackForm = document.getElementById("paystack-checkout-step");
        if (paystackForm) {
          paystackForm.addEventListener("submit", async function (e) {
            e.preventDefault();
            const phone = normalizeKenyanPhone(document.getElementById("paystack-phone-input").value);
            const email = document.getElementById("paystack-email-input").value.trim() || (state.user && state.user.email) || "";
            const location = getCheckoutLocationString();
            const phoneErr = document.getElementById("paystack-phone-error");
            const statusErr = document.getElementById("paystack-status-error");
            const submitBtn = document.getElementById("paystack-submit-btn");

            if (!phone) {
              phoneErr.classList.remove("hidden");
              return;
            }
            phoneErr.classList.add("hidden");
            statusErr.classList.add("hidden");

            const totals = getCartTotals();
            const deliveryLabel = state.deliveryMethod === "rider" ? "Nairobi Rider (KSh 300)" : "CBD Pickup (Free)";
            const orderItems = state.cart.map(function (i) {
              return { productId: i.productId, name: i.name, size: i.size, qty: i.qty, price: i.price };
            });

            submitBtn.disabled = true;
            submitBtn.textContent = "Connecting to M-Pesa...";
            try {
              const resp = await fetch("/api/paystack/initialize", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  total: totals.total,
                  phone: phone,
                  email: email,
                  location: location,
                  delivery: deliveryLabel,
                  items: orderItems
                })
              });
              const data = await resp.json();
              if (!resp.ok || !data.authorization_url) {
                statusErr.textContent = (data && data.error) || "Instant M-Pesa is not ready yet. Switch to Send Money (0718 324 298) above.";
                statusErr.classList.remove("hidden");
                submitBtn.disabled = false;
                submitBtn.textContent = "Pay Now with M-Pesa (Instant)";
                return;
              }
              try {
                sessionStorage.setItem("offcut_pending_paystack", JSON.stringify({
                  reference: data.reference,
                  phone: phone,
                  email: email,
                  location: location,
                  delivery: deliveryLabel,
                  items: orderItems,
                  total: totals.total
                }));
              } catch (_e) {}
              window.location.href = data.authorization_url;
            } catch (_err) {
              statusErr.textContent = "Could not reach payment server. Switch to Send Money (0718 324 298) above.";
              statusErr.classList.remove("hidden");
              submitBtn.disabled = false;
              submitBtn.textContent = "Pay Now with M-Pesa (Instant)";
            }
          });
        }

        // Option 1: Tightened Send Money (0718 324 298) — strict 10-char code, duplicate check, NO stock deduction until Seller confirms Paid
        document.getElementById("mpesa-phone-step").addEventListener("submit", async function (e) {
          e.preventDefault();
          const rawCode = document.getElementById("mpesa-code-input").value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
          const phone = normalizeKenyanPhone(document.getElementById("mpesa-phone-input").value);
          const codeErr = document.getElementById("mpesa-code-error");
          const phoneErr = document.getElementById("mpesa-phone-error");

          if (!/^[A-Z0-9]{10}$/.test(rawCode) || !/[A-Z]/.test(rawCode) || !/[0-9]/.test(rawCode)) {
            codeErr.textContent = "Enter the exact 10-character M-Pesa code from your SMS (letters & numbers, e.g. TK84M9P2Q1).";
            codeErr.classList.remove("hidden");
            return;
          }

          const dupLocal = state.orders.some(function (o) {
            return String(o.receipt || "").toUpperCase() === rawCode && o.status !== "Failed";
          });
          if (dupLocal) {
            codeErr.textContent = "This M-Pesa code has already been submitted. Please enter your new payment code.";
            codeErr.classList.remove("hidden");
            return;
          }
          codeErr.classList.add("hidden");

          if (!phone) {
            phoneErr.classList.remove("hidden");
            return;
          }
          phoneErr.classList.add("hidden");

          const totals = getCartTotals();
          const location = getCheckoutLocationString();
          const deliveryLabel = state.deliveryMethod === "rider" ? "Nairobi Rider (KSh 300)" : "CBD Pickup (Free)";
          const orderItems = state.cart.map(function (i) {
            return { productId: i.productId, name: i.name, size: i.size, qty: i.qty, price: i.price };
          });

          const newOrder = {
            id: "ORD-" + Date.now(),
            receipt: rawCode,
            buyerEmail: (state.user && state.user.email) || "",
            phone: phone,
            location: location,
            delivery: deliveryLabel,
            items: orderItems,
            total: totals.total,
            status: "Pending",
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          };

          // Save order directly to Supabase (NO .select() so anon buyers pass RLS cleanly!)
          if (isCloudConfigured && supabase) {
            try {
              const { error } = await supabase
                .from("orders")
                .insert({
                  receipt: newOrder.receipt,
                  buyer_email: newOrder.buyerEmail,
                  phone: newOrder.phone,
                  location: newOrder.location,
                  delivery: newOrder.delivery,
                  items: newOrder.items,
                  total: newOrder.total,
                  status: "Pending"
                });
              if (error) {
                console.error("Cloud order insert failed:", error);
                showToast("Order logged locally — run the Supabase orders INSERT policy so it syncs to Seller Mode.");
              }
            } catch (err) {
              console.warn("Cloud order insert skipped:", err);
            }
          }

          // Do NOT deduct stock yet — stock only deducts when Seller confirms M-Pesa SMS as Paid!
          state.orders.unshift(newOrder);
          state.cart = [];
          persistState();
          renderCart();
          renderBuyerView();

          const itemsSummary = orderItems.map(function (i) { return i.qty + "x " + i.name + " (" + i.size + ")"; }).join(", ");
          const waText = encodeURIComponent(
            "Hi Offcut! I submitted an M-Pesa Send Money order for verification.\n" +
            "M-Pesa Code: " + rawCode + "\n" +
            "Total: " + formatKES(totals.total) + "\n" +
            "Items: " + itemsSummary + "\n" +
            "Delivery: " + deliveryLabel + " — " + location + "\n" +
            "Phone: " + phone
          );

          setMpesaResultScreen({
            verified: false,
            code: rawCode,
            phone: phone,
            total: totals.total,
            waHref: "https://wa.me/" + WHATSAPP_PHONE + "?text=" + waText,
            message: "We logged code " + rawCode + ". Your order is NOT confirmed yet — the seller will verify your M-Pesa SMS on 0718 324 298 before packing. Tap below to send your order on WhatsApp."
          });
          showToast("Order logged — pending M-Pesa SMS verification", "mpesa");
        });

        document.getElementById("mpesa-done-btn").addEventListener("click", function () {
          document.getElementById("mpesa-modal").classList.add("hidden");
        });

        // Seller Auth & Tabs
        document.getElementById("seller-login-form").addEventListener("submit", function (e) {
          e.preventDefault();
          const pin = document.getElementById("seller-pin-input").value.trim();
          const shop = document.getElementById("seller-shop-input").value.trim() || "Offcut Nairobi";
          if (pin !== "1234") {
            document.getElementById("seller-login-error").classList.remove("hidden");
            return;
          }
          document.getElementById("seller-login-error").classList.add("hidden");
          state.sellerUnlocked = true;
          state.sellerShopName = shop;
          document.getElementById("seller-auth-gate").classList.add("hidden");
          document.getElementById("seller-dashboard").classList.remove("hidden");
          renderSellerDashboard();
          showToast("Welcome to Seller Studio, " + shop);
        });



        document.getElementById("tab-upload-btn").addEventListener("click", function () { setSellerTab("upload"); });
        document.getElementById("tab-inventory-btn").addEventListener("click", function () { setSellerTab("inventory"); });
        document.getElementById("tab-orders-btn").addEventListener("click", function () { setSellerTab("orders"); });

        // Upload form live preview & image compression
        document.getElementById("garment-file-input").addEventListener("change", function (e) {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          compressUploadedImage(file, function (dataUrl, origBytes, compBytes) {
            state.uploadImage = dataUrl;
            document.getElementById("upload-preview-img").src = dataUrl;
            const origKB = Math.max(1, Math.round(origBytes / 1024));
            const compKB = Math.max(1, Math.round(compBytes / 1024));
            document.getElementById("upload-compression-info").textContent =
              "Optimized for zero lag: " + origKB + " KB → " + compKB + " KB";
            showToast("Photo compressed to " + compKB + " KB for fast loading");
          });
        });

        document.getElementById("garment-back-file-input").addEventListener("change", function (e) {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          compressUploadedImage(file, function (dataUrl, _o, compBytes) {
            state.uploadBackImage = dataUrl;
            document.getElementById("upload-back-info").textContent = "Back photo ready (" + Math.max(1, Math.round(compBytes / 1024)) + " KB)";
            document.getElementById("clear-back-photo-btn").classList.remove("hidden");
          });
        });
        document.getElementById("clear-back-photo-btn").addEventListener("click", function () {
          state.uploadBackImage = null;
          document.getElementById("garment-back-file-input").value = "";
          document.getElementById("upload-back-info").textContent = "+ Add Back Photo (Optional — for back prints)";
          document.getElementById("clear-back-photo-btn").classList.add("hidden");
        });
        document.getElementById("use-sample-photo-btn").addEventListener("click", function () {
          state.samplePhotoIdx = (state.samplePhotoIdx + 1) % SAMPLE_PHOTOS.length;
          state.uploadImage = SAMPLE_PHOTOS[state.samplePhotoIdx];
          document.getElementById("upload-preview-img").src = state.uploadImage;
          document.getElementById("upload-compression-info").textContent = "Using optimized studio garment photo";
        });

        document.getElementById("garment-name-input").addEventListener("input", function (e) {
          document.getElementById("upload-preview-name").textContent = e.target.value.trim() || "Your New Garment";
        });
        document.getElementById("garment-price-input").addEventListener("input", function (e) {
          const val = Number(e.target.value);
          document.getElementById("upload-preview-price").textContent = val > 0 ? formatKES(val) : "KSh 0";
        });
        document.getElementById("garment-category-input").addEventListener("change", function (e) {
          document.getElementById("upload-preview-cat").textContent = e.target.value + " · " + state.sellerShopName;
        });

        document.getElementById("upload-garment-form").addEventListener("submit", function (e) {
          e.preventDefault();
          const name = document.getElementById("garment-name-input").value.trim();
          const price = Number(document.getElementById("garment-price-input").value);
          const category = document.getElementById("garment-category-input").value;
          const color = "Multi";
          const stock = Math.max(1, Number(document.getElementById("garment-stock-input").value) || 1);
          const desc = document.getElementById("garment-desc-input").value.trim();
          const sizes = Array.from(document.querySelectorAll(".upload-size-cb:checked")).map(function (cb) {
            return cb.value;
          });

          if (!name || price <= 0) return;
          const newProduct = {
            id: "drop-" + Date.now(),
            name: name,
            price: price,
            category: category,
            color: color,
            seller: state.sellerShopName,
            sizes: sizes.length ? sizes : ["M", "L"],
            stock: stock,
            description: desc || "Fresh drop uploaded via Seller Studio.",
            image: state.uploadImage,
            backImage: state.uploadBackImage || null
          };
          state.uploadBackImage = null;
          document.getElementById("upload-back-info").textContent = "+ Add Back Photo (Optional — for back prints)";
          document.getElementById("clear-back-photo-btn").classList.add("hidden");

          state.products.unshift(newProduct);
          saveProductToCloud(newProduct);
          state.hoveredIdx = 0;
          persistState();

          e.target.reset();
          document.getElementById("upload-preview-name").textContent = "Your New Garment";
          document.getElementById("upload-preview-price").textContent = "KSh 3,500";
          renderSellerDashboard();
          showToast("Published \"" + name + "\" to the live rack!", "mpesa");
        });

        // Bulk Quick-Upload Listeners
        document.getElementById("upload-mode-single-btn").addEventListener("click", function () { setUploadMode("single"); });
        document.getElementById("upload-mode-bulk-btn").addEventListener("click", function () { setUploadMode("bulk"); });

        document.getElementById("bulk-files-input").addEventListener("change", function (e) {
          const files = Array.from(e.target.files || []);
          if (!files.length) return;
          const defPrice = Math.max(100, Number(document.getElementById("bulk-default-price").value) || 2800);
          const defStock = Math.max(1, Number(document.getElementById("bulk-default-stock").value) || 5);
          const baseName = document.getElementById("bulk-base-name").value.trim();
          const startNum = state.bulkQueue.length;
          let processed = 0;
          files.forEach(function (file, idx) {
            compressUploadedImage(file, function (dataUrl, _o, _c, detectedColor) {
              const guessed = guessGarmentFromFilename(file.name);
              const color = detectedColor || "Black";
              const numLabel = "#" + String(startNum + idx + 1).padStart(2, "0");
              let smartName = guessed.name;
              if (baseName) {
                smartName = color + " " + baseName + " " + numLabel;
              } else if (isCameraFilename(file.name)) {
                smartName = color + " " + singularCategory(guessed.category) + " " + numLabel;
              }
              state.bulkQueue.push({
                name: smartName,
                price: defPrice,
                category: guessed.category,
                color: color,
                stock: defStock,
                image: dataUrl
              });
              processed += 1;
              if (processed === files.length) {
                renderBulkQueue();
                showToast("Auto-named & compressed " + files.length + " photos!");
              }
            });
          });
          e.target.value = "";
        });

        document.getElementById("bulk-demo-batch-btn").addEventListener("click", function () {
          const defPrice = Math.max(100, Number(document.getElementById("bulk-default-price").value) || 2800);
          const defStock = Math.max(1, Number(document.getElementById("bulk-default-stock").value) || 5);
          const demoBatch = [
            { name: "Washed Oversized Studio Tee", price: defPrice, category: "Tees", stock: defStock, image: SAMPLE_PHOTOS[0] },
            { name: "Nairobi Heavy Fleece Hoodie", price: 5200, category: "Hoodies", stock: defStock, image: SAMPLE_PHOTOS[1] },
            { name: "Drop 02 Crimson Track Top", price: 6500, category: "Jackets", stock: defStock, image: SAMPLE_PHOTOS[4] },
            { name: "Olive Field Chore Jacket", price: 7000, category: "Jackets", stock: defStock, image: SAMPLE_PHOTOS[5] }
          ];
          state.bulkQueue = state.bulkQueue.concat(demoBatch);
          renderBulkQueue();
          showToast("Loaded 4 demo items into batch queue");
        });

        document.getElementById("bulk-apply-defaults-btn").addEventListener("click", function () {
          if (!state.bulkQueue.length) return;
          const baseName = document.getElementById("bulk-base-name").value.trim();
          const p = Math.max(100, Number(document.getElementById("bulk-default-price").value) || 2800);
          const c = document.getElementById("bulk-default-category").value;
          const s = Math.max(1, Number(document.getElementById("bulk-default-stock").value) || 5);
          state.bulkQueue.forEach(function (item, idx) {
            item.price = p;
            item.category = c;
            item.stock = s;
            if (baseName) {
              const prefix = item.color ? item.color + " " : "";
              item.name = prefix + baseName + " #" + String(idx + 1).padStart(2, "0");
            }
          });
          renderBulkQueue();
          showToast("Updated & auto-named all " + state.bulkQueue.length + " items!");
        });

        document.getElementById("bulk-paste-toggle-btn").addEventListener("click", function () {
          document.getElementById("bulk-paste-box").classList.toggle("hidden");
        });

        document.getElementById("bulk-paste-apply-btn").addEventListener("click", function () {
          const lines = document.getElementById("bulk-paste-textarea").value
            .split(/\r?\n/)
            .map(function (l) { return l.trim(); })
            .filter(Boolean);
          if (!lines.length || !state.bulkQueue.length) {
            showToast("Queue photos first and paste at least one name.");
            return;
          }
          let applied = 0;
          state.bulkQueue.forEach(function (item, idx) {
            if (lines[idx]) {
              item.name = lines[idx];
              applied += 1;
            }
          });
          renderBulkQueue();
          document.getElementById("bulk-paste-box").classList.add("hidden");
          showToast("Renamed " + applied + " item(s) from your pasted list!");
        });

        document.getElementById("bulk-queue-list").addEventListener("input", function (e) {
          const nameEl = e.target.closest("[data-bq-name]");
          const priceEl = e.target.closest("[data-bq-price]");
          const stockEl = e.target.closest("[data-bq-stock]");
          if (nameEl) state.bulkQueue[Number(nameEl.dataset.bqName)].name = nameEl.value;
          if (priceEl) state.bulkQueue[Number(priceEl.dataset.bqPrice)].price = Number(priceEl.value) || 100;
          if (stockEl) state.bulkQueue[Number(stockEl.dataset.bqStock)].stock = Math.max(1, Number(stockEl.value) || 1);
        });

        document.getElementById("bulk-queue-list").addEventListener("change", function (e) {
          const catEl = e.target.closest("[data-bq-cat]");
          if (catEl) state.bulkQueue[Number(catEl.dataset.bqCat)].category = catEl.value;
        });

        document.getElementById("bulk-queue-list").addEventListener("click", function (e) {
          const rem = e.target.closest("[data-bq-remove]");
          if (!rem) return;
          state.bulkQueue.splice(Number(rem.dataset.bqRemove), 1);
          renderBulkQueue();
        });

        document.getElementById("bulk-clear-btn").addEventListener("click", function () {
          state.bulkQueue = [];
          renderBulkQueue();
        });

        document.getElementById("bulk-publish-btn").addEventListener("click", function () {
          if (!state.bulkQueue.length) return;
          const count = state.bulkQueue.length;
          state.bulkQueue.slice().reverse().forEach(function (item, idx) {
            const created = {
              id: "bulk-" + Date.now() + "-" + idx,
              name: item.name.trim() || "New Piece",
              price: Math.max(100, Number(item.price) || 2500),
              category: item.category || "New Drops",
              color: item.color || "Black",
              seller: state.sellerShopName,
              sizes: ["S", "M", "L", "XL"],
              stock: Math.max(1, Number(item.stock) || 5),
              description: "Batch-uploaded via Seller Studio.",
              image: item.image,
              backImage: null
            };
            state.products.unshift(created);
            saveProductToCloud(created);
          });
          state.bulkQueue = [];
          state.hoveredIdx = 0;
          persistState();
          renderSellerDashboard();
          showToast("Published " + count + " clothes to the live storefront!", "mpesa");
        });

        // Seller Inventory Fast-Find & Bulk Actions
        document.getElementById("inv-search-input").addEventListener("input", function (e) {
          state.invSearch = e.target.value;
          renderSellerDashboard();
        });
        document.getElementById("inv-cat-filter").addEventListener("change", function (e) {
          state.invCat = e.target.value;
          renderSellerDashboard();
        });
        document.getElementById("inv-sort-select").addEventListener("change", function (e) {
          state.invSort = e.target.value;
          renderSellerDashboard();
        });
        document.getElementById("inv-status-filters").addEventListener("click", function (e) {
          const btn = e.target.closest("[data-inv-status]");
          if (!btn) return;
          state.invStatus = btn.dataset.invStatus;
          document.querySelectorAll(".inv-status-chip").forEach(function (chip) {
            const active = chip.dataset.invStatus === state.invStatus;
            chip.className =
              "inv-status-chip px-3 py-1 rounded-full text-[11px] uppercase tracking-[0.1em] " +
              (active ? "font-bold bg-[#2563eb] text-white" : "font-semibold bg-slate-100 text-slate-700 border border-slate-300");
          });
          renderSellerDashboard();
        });

        document.getElementById("inv-select-all-cb").addEventListener("change", function (e) {
          const visibleIds = getFilteredSellerInventory().map(function (p) { return p.id; });
          state.invSelected = e.target.checked ? visibleIds : [];
          renderSellerDashboard();
        });

        document.getElementById("inv-bulk-set-cat-btn").addEventListener("click", function () {
          const newCat = document.getElementById("inv-bulk-cat-select").value;
          if (!state.invSelected.length) {
            showToast("Select at least one item first.");
            return;
          }
          state.products.forEach(function (p) {
            if (state.invSelected.indexOf(p.id) >= 0) p.category = newCat;
          });
          persistState();
          renderSellerDashboard();
          syncCategoryUI();
          showToast("Moved " + state.invSelected.length + " item(s) to " + newCat);
        });

        document.getElementById("inv-bulk-set-price-btn").addEventListener("click", function () {
          const val = Number(document.getElementById("inv-bulk-price-input").value);
          if (!state.invSelected.length || val < 100) {
            showToast("Select items and enter a valid price (min KSh 100).");
            return;
          }
          state.products.forEach(function (p) {
            if (state.invSelected.indexOf(p.id) >= 0) p.price = val;
          });
          persistState();
          renderSellerDashboard();
          showToast("Updated price to " + formatKES(val) + " for " + state.invSelected.length + " items");
        });

        document.getElementById("inv-bulk-add-stock-btn").addEventListener("click", function () {
          if (!state.invSelected.length) {
            showToast("Select at least one item first.");
            return;
          }
          state.products.forEach(function (p) {
            if (state.invSelected.indexOf(p.id) >= 0) p.stock += 5;
          });
          persistState();
          renderSellerDashboard();
          showToast("Added +5 stock to " + state.invSelected.length + " items");
        });

        document.getElementById("inv-bulk-soldout-btn").addEventListener("click", function () {
          if (!state.invSelected.length) {
            showToast("Select at least one item first.");
            return;
          }
          state.products.forEach(function (p) {
            if (state.invSelected.indexOf(p.id) >= 0) p.stock = 0;
          });
          persistState();
          renderSellerDashboard();
          showToast("Marked " + state.invSelected.length + " items as Sold Out");
        });

        // Seller Inventory row actions
        document.getElementById("seller-inventory-list").addEventListener("click", function (e) {
          const dec = e.target.closest("[data-inv-stock-dec]");
          const inc = e.target.closest("[data-inv-stock-inc]");
          const clone = e.target.closest("[data-inv-clone]");
          const del = e.target.closest("[data-inv-delete]");
          if (dec) {
            const p = state.products.find(function (x) { return x.id === dec.dataset.invStockDec; });
            if (p) {
              p.stock = Math.max(0, p.stock - 1);
              updateProductInCloud(p);
              persistState();
              renderSellerDashboard();
            }
          } else if (inc) {
            const p = state.products.find(function (x) { return x.id === inc.dataset.invStockInc; });
            if (p) {
              p.stock += 1;
              updateProductInCloud(p);
              persistState();
              renderSellerDashboard();
            }
          } else if (clone) {
            const orig = state.products.find(function (x) { return x.id === clone.dataset.invClone; });
            if (orig) {
              state.products.unshift({
                id: "clone-" + Date.now(),
                name: orig.name + " (Copy)",
                price: orig.price,
                category: orig.category,
                seller: orig.seller,
                sizes: orig.sizes.slice(),
                stock: orig.stock,
                description: orig.description,
                image: orig.image
              });
              persistState();
              renderSellerDashboard();
              showToast("Cloned '" + orig.name + "' — edit price or photo anytime");
            }
          } else if (del) {
            const id = del.dataset.invDelete;
            deleteProductInCloud(id);
            state.products = state.products.filter(function (x) { return x.id !== id; });
            state.invSelected = state.invSelected.filter(function (x) { return x !== id; });
            persistState();
            renderSellerDashboard();
            showToast("Removed garment from storefront.");
          }
        });

        document.getElementById("seller-inventory-list").addEventListener("change", function (e) {
          const sel = e.target.closest("[data-inv-select]");
          if (sel) {
            const id = sel.dataset.invSelect;
            if (sel.checked) {
              if (state.invSelected.indexOf(id) < 0) state.invSelected.push(id);
            } else {
              state.invSelected = state.invSelected.filter(function (x) { return x !== id; });
            }
            document.getElementById("inv-selected-count").textContent = state.invSelected.length + " selected";
            return;
          }
          const catSelect = e.target.closest("[data-inv-cat]");
          if (catSelect) {
            const prod = state.products.find(function (x) { return x.id === catSelect.dataset.invCat; });
            if (prod) {
              prod.category = catSelect.value;
              updateProductInCloud(prod);
              persistState();
              renderSellerDashboard();
              syncCategoryUI();
              showToast("Moved '" + prod.name + "' to " + prod.category);
            }
            return;
          }
          const priceInput = e.target.closest("[data-inv-price]");
          if (!priceInput) return;
          const p = state.products.find(function (x) { return x.id === priceInput.dataset.invPrice; });
          const val = Number(priceInput.value);
          if (p && val >= 100) {
            p.price = val;
            updateProductInCloud(p);
            persistState();
            showToast("Updated price for " + p.name);
          }
        });

        // Clicking any of the 4 summary cards filters orders immediately
        document.querySelectorAll("[data-order-summary]").forEach(function (card) {
          card.addEventListener("click", function () {
            state.orderFilter = card.dataset.orderSummary;
            renderSellerDashboard();
          });
        });

        // Auto-refresh orders from Supabase whenever seller opens the Orders tab
        const tabOrdersBtn = document.getElementById("seller-tab-orders");
        if (tabOrdersBtn) {
          tabOrdersBtn.addEventListener("click", function () {
            syncFromSupabase();
          });
        }

        // Seller Order filter tabs
        const orderFiltersEl = document.getElementById("seller-order-filters");
        if (orderFiltersEl) {
          orderFiltersEl.addEventListener("click", function (e) {
            const btn = e.target.closest("[data-order-filter]");
            if (!btn) return;
            state.orderFilter = btn.dataset.orderFilter;
            renderSellerDashboard();
          });
        }

        // Seller Order status update (one-tap next step or direct stage tap) + Supabase sync
        async function updateOrderStatusInCloud(order) {
          if (!isCloudConfigured || !supabase) return;
          try {
            const { error } = await supabase
              .from("orders")
              .update({ status: order.status })
              .eq("id", order.id);
            if (error) throw error;
          } catch (err) {
            console.warn("Cloud order status update failed:", err);
            showToast("Saved locally — cloud sync failed: " + (err.message || err));
          }
        }

        const refreshOrdBtn = document.getElementById("seller-refresh-orders-btn");
        if (refreshOrdBtn) {
          refreshOrdBtn.addEventListener("click", async function () {
            refreshOrdBtn.textContent = "Refreshing...";
            await syncFromSupabase();
            refreshOrdBtn.textContent = "↻ Refresh";
            showToast("Orders refreshed from cloud");
          });
        }

        function deductOrderStockOnce(order) {
          if (!order || order._stockDeducted || !Array.isArray(order.items)) return;
          order._stockDeducted = true;
          order.items.forEach(function (item) {
            const prod = state.products.find(function (p) {
              return (item.productId && String(p.id) === String(item.productId)) || p.name === item.name;
            });
            if (prod) {
              prod.stock = Math.max(0, Number(prod.stock || 0) - Number(item.qty || 1));
              updateProductInCloud(prod);
            }
          });
        }

        document.getElementById("seller-orders-list").addEventListener("click", function (e) {
          const rejectBtn = e.target.closest("[data-reject-order]");
          if (rejectBtn) {
            const order = state.orders.find(function (o) { return String(o.id) === String(rejectBtn.dataset.rejectOrder); });
            if (!order) return;
            order.status = "Failed";
            persistState();
            renderSellerDashboard();
            updateOrderStatusInCloud(order);
            showToast("Order " + order.receipt + " marked Rejected / Fake");
            return;
          }

          const advanceBtn = e.target.closest("[data-advance-order]");
          const stepBtn = e.target.closest("[data-set-order-status]");
          const targetId = advanceBtn ? advanceBtn.dataset.advanceOrder : (stepBtn ? stepBtn.dataset.setOrderStatus : null);
          const nextStatus = advanceBtn ? advanceBtn.dataset.nextStatus : (stepBtn ? stepBtn.dataset.status : null);
          if (!targetId || !nextStatus) return;

          const order = state.orders.find(function (o) { return String(o.id) === String(targetId); });
          if (!order || order.status === nextStatus) return;
          const prevStatus = order.status;
          order.status = nextStatus;
          if (prevStatus === "Pending" && (nextStatus === "Paid" || nextStatus === "Packed" || nextStatus === "Dispatched")) {
            deductOrderStockOnce(order);
          }
          persistState();
          renderSellerDashboard();
          renderBuyerView();
          updateOrderStatusInCloud(order);
          const label = nextStatus === "Pending" ? "Ordered (Pending)" : nextStatus;
          showToast("Order " + order.receipt + " marked " + label);
        });

        // Keyboard navigation & resize
        window.addEventListener("keydown", function (e) {
          const detailOpen = !document.getElementById("detail-modal").classList.contains("hidden");
          if (detailOpen) {
            if (e.key === "Escape") closeDetailModal();
            if (e.key === "ArrowRight") stepDetailModal(1);
            if (e.key === "ArrowLeft") stepDetailModal(-1);
            return;
          }
        });
      }

      /* ==================== SPATIAL CLOSET × 3D GLASS ARC ==================== */
      let arcIdx = 0;
      let dockSize = "M";

      const MOOD_PALETTES = {
        "offcut-1": { a: "rgba(139, 92, 246, 0.14)", b: "rgba(245, 158, 11, 0.12)", ring: "#141416" },
        "offcut-2": { a: "rgba(14, 165, 233, 0.14)", b: "rgba(99, 102, 241, 0.12)", ring: "#0284c7" },
        "offcut-3": { a: "rgba(217, 119, 6, 0.16)", b: "rgba(194, 65, 12, 0.12)", ring: "#b45309" },
        "offcut-4": { a: "rgba(100, 116, 139, 0.12)", b: "rgba(56, 189, 248, 0.12)", ring: "#334155" },
        "offcut-5": { a: "rgba(225, 29, 72, 0.16)", b: "rgba(249, 115, 22, 0.12)", ring: "#be123c" },
        "offcut-6": { a: "rgba(16, 185, 129, 0.16)", b: "rgba(202, 138, 4, 0.12)", ring: "#047857" }
      };

      const FALLBACK_MOODS = [
        { a: "rgba(236, 72, 153, 0.26)", b: "rgba(99, 102, 241, 0.22)", ring: "#f472b6" },
        { a: "rgba(20, 184, 166, 0.26)", b: "rgba(245, 158, 11, 0.20)", ring: "#2dd4bf" },
        { a: "rgba(249, 115, 22, 0.28)", b: "rgba(225, 29, 72, 0.20)", ring: "#fb923c" }
      ];

      function applyGarmentMood(product) {
        if (!product) return;
        const mood = MOOD_PALETTES[product.id] || FALLBACK_MOODS[product.name.length % FALLBACK_MOODS.length];
        document.documentElement.style.setProperty("--mood-a", mood.a);
        document.documentElement.style.setProperty("--mood-b", mood.b);
        document.documentElement.style.setProperty("--mood-ring", mood.ring);
      }

      let activeBuyerTab = "showroom"; // "showroom" | "shopall"

      function setBuyerTab(tab) {
        activeBuyerTab = tab;
        const isShowroom = tab === "showroom";
        document.getElementById("buyer-tab-showroom").classList.toggle("hidden", !isShowroom);
        document.getElementById("buyer-tab-shopall").classList.toggle("hidden", isShowroom);
        document.getElementById("tab-buyer-showroom").className =
          "px-3 sm:px-3.5 py-1 rounded-full text-[11px] uppercase tracking-[0.12em] transition-colors " +
          (isShowroom ? "font-bold bg-[#141416] text-white" : "font-semibold text-[#6b6660] hover:text-[#141416]");
        document.getElementById("tab-buyer-shopall").className =
          "px-3 sm:px-3.5 py-1 rounded-full text-[11px] uppercase tracking-[0.12em] transition-colors " +
          (!isShowroom ? "font-bold bg-[#141416] text-white" : "font-semibold text-[#6b6660] hover:text-[#141416]");
        renderBuyerView();
      }

      function getAvailableCategories() {
        const available = ["All"];
        ALL_CATEGORIES.forEach(function (cat) {
          const hasAvailable = state.products.some(function (p) {
            return p.category === cat && p.stock > 0;
          });
          if (hasAvailable) available.push(cat);
        });
        state.products.forEach(function (p) {
          if (p.stock > 0 && p.category && available.indexOf(p.category) < 0) {
            available.push(p.category);
          }
        });
        return available;
      }

      function syncCategoryUI() {
        const cats = getAvailableCategories();
        if (cats.indexOf(state.category) < 0) {
          state.category = "All";
        }

        const spatialBar = document.getElementById("spatial-top-tabs");
        if (spatialBar) {
          spatialBar.innerHTML = cats
            .map(function (cat) {
              const active = cat === state.category;
              return (
                '<button type="button" data-spatial-cat="' + escapeHtml(cat) + '" class="spatial-tab shrink-0 whitespace-nowrap px-3 sm:px-4 py-1 sm:py-1.5 rounded-full text-[10px] sm:text-[11px] uppercase tracking-[0.1em] sm:tracking-[0.12em] transition-colors ' +
                (active ? "font-bold bg-[#141416] text-white" : "font-semibold text-[#524d47] hover:text-[#141416]") +
                '">' + escapeHtml(cat) + "</button>"
              );
            })
            .join("");
        }

        const shopallBar = document.getElementById("shopall-cat-bar");
        if (shopallBar) {
          shopallBar.innerHTML = cats
            .map(function (cat) {
              const active = cat === state.category;
              return (
                '<button type="button" data-shopall-cat="' + escapeHtml(cat) + '" class="shopall-cat px-3.5 py-1.5 rounded-full text-[11px] uppercase tracking-[0.12em] transition-colors ' +
                (active ? "font-bold bg-[#141416] text-white" : "font-semibold border border-black/15 text-[#524d47] hover:text-[#141416] bg-white") +
                '">' + escapeHtml(cat) + "</button>"
              );
            })
            .join("");
        }
      }

      function renderSpatialDock(product) {
        if (!product) return;
        applyGarmentMood(product);
        if (product.sizes.indexOf(dockSize) < 0) {
          dockSize = product.sizes[0] || "M";
        }
        document.getElementById("dock-img").src = product.image;
        document.getElementById("dock-meta").textContent =
          product.category + " · " + (product.stock > 0 ? product.stock + " left" : "Sold Out");
        document.getElementById("dock-name").textContent = product.name;
        document.getElementById("dock-price").textContent = formatKES(product.price);
        document.getElementById("dock-add-btn").dataset.productId = product.id;
        document.getElementById("dock-mpesa-btn").dataset.productId = product.id;
        document.getElementById("dock-add-btn").disabled = product.stock <= 0;
        document.getElementById("dock-mpesa-btn").disabled = product.stock <= 0;

        const sizesWrap = document.getElementById("dock-sizes");
        sizesWrap.innerHTML = product.sizes
          .map(function (sz) {
            const active = sz === dockSize;
            return (
              '<button type="button" data-dock-size="' + sz + '" class="w-8 h-8 rounded-full text-[11px] font-bold transition-colors ' +
              (active ? "bg-[#141416] text-white" : "bg-black/5 text-[#141416] hover:bg-black/15") +
              '">' + sz + "</button>"
            );
          })
          .join("");
      }

      function renderSpatialArc() {
        const stage = document.getElementById("spatial-arc-stage");
        if (!stage) return;
        const products = getFilteredProducts();

        if (!products.length) {
          stage.innerHTML =
            '<div class="h-full flex items-center justify-center px-6">' +
            '<div class="glass-panel rounded-2xl px-7 py-6 text-center max-w-sm">' +
            '<p class="font-editorial italic text-2xl text-[#141416]">No pieces in this category yet</p>' +
            '<p class="text-xs text-[#524d47] mt-1.5">Switch back to All or upload new drops in Seller Mode.</p>' +
            '<button type="button" data-reset-cat="All" class="mt-4 px-4 py-1.5 rounded-full bg-[#141416] text-white text-[11px] font-bold uppercase tracking-[0.12em] hover:bg-[#2c2c30]">View All Pieces</button>' +
            "</div>" +
            "</div>";
          const resetBtn = stage.querySelector("[data-reset-cat]");
          if (resetBtn) {
            resetBtn.addEventListener("click", function () {
              state.category = "All";
              state.colorFilter = "All";
              arcIdx = 0;
              renderBuyerView();
            });
          }
          return;
        }

        if (arcIdx >= products.length) arcIdx = 0;
        if (arcIdx < 0) arcIdx = products.length - 1;

        const stageW = stage.clientWidth || 720;
        const isMobile = stageW < 540;
        const stepX = isMobile ? 170 : 272;

        stage.innerHTML = "";
        products.forEach(function (p, i) {
          let rel = i - arcIdx;
          const half = Math.floor(products.length / 2);
          if (products.length > 2) {
            if (rel > half) rel -= products.length;
            if (rel < -half) rel += products.length;
          }
          if (Math.abs(rel) > 2) return;

          const isCenter = rel === 0;
          const tx = rel * stepX;
          const tz = -Math.abs(rel) * 110;
          const ty = Math.abs(rel) * 16;
          const rotY = -rel * 20;
          const sc = isCenter ? 1 : Math.abs(rel) === 1 ? 0.8 : 0.64;
          const op = isCenter ? 1 : Math.abs(rel) === 1 ? 0.78 : 0.42;

          const card = document.createElement("div");
          card.className = "arc-card " + (isCenter ? "is-center" : "");
          card.style.transform =
            "translate3d(" + tx + "px, " + ty + "px, " + tz + "px) rotateY(" + rotY + "deg) scale(" + sc + ")";
          card.style.opacity = String(op);
          card.style.zIndex = String(20 - Math.abs(rel) * 5);
          card.setAttribute("role", "button");
          card.setAttribute("tabindex", "0");
          card.setAttribute("aria-label", p.name);

          const isFlipped = isCenter && p.backImage && state.showroomFlippedId === p.id;
          const displaySrc = isFlipped ? p.backImage : p.image;
          card.innerHTML =
            '<img src="' + displaySrc + '" alt="' + escapeHtml(p.name) + '" decoding="async" class="' +
            (displaySrc.startsWith("data:image/jpeg") ? "rounded-2xl shadow-2xl object-cover" : "") + '" />' +
            (isCenter && p.backImage
              ? '<button type="button" data-flip-id="' + p.id + '" class="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-[#141416]/85 hover:bg-[#141416] text-white text-[10px] font-bold uppercase tracking-[0.12em] shadow-md transition-colors">' +
                (isFlipped ? "↻ Front" : "↻ Back") +
                "</button>"
              : "");

          card.addEventListener("click", function (ev) {
            const flipBtn = ev.target.closest("[data-flip-id]");
            if (flipBtn) {
              ev.stopPropagation();
              state.showroomFlippedId = state.showroomFlippedId === p.id ? null : p.id;
              renderSpatialArc();
              return;
            }
            if (!isCenter) {
              arcIdx = i;
              state.showroomFlippedId = null;
              renderSpatialArc();
            } else {
              openDetailModal(p.id);
            }
          });

          stage.appendChild(card);
        });

        renderSpatialDock(products[arcIdx]);
      }

      function initSpatialHero() {
        document.getElementById("spatial-top-tabs").addEventListener("click", function (e) {
          const btn = e.target.closest("[data-spatial-cat]");
          if (!btn) return;
          state.category = btn.dataset.spatialCat;
          arcIdx = 0;
          syncCategoryUI();
          renderBuyerView();
        });



        document.getElementById("arc-prev-btn").addEventListener("click", function () {
          const prods = getFilteredProducts();
          if (!prods.length) return;
          arcIdx = (arcIdx - 1 + prods.length) % prods.length;
          renderSpatialArc();
        });

        document.getElementById("arc-next-btn").addEventListener("click", function () {
          const prods = getFilteredProducts();
          if (!prods.length) return;
          arcIdx = (arcIdx + 1) % prods.length;
          renderSpatialArc();
        });

        document.getElementById("dock-sizes").addEventListener("click", function (e) {
          const btn = e.target.closest("[data-dock-size]");
          if (!btn) return;
          dockSize = btn.dataset.dockSize;
          const prods = getFilteredProducts();
          if (prods[arcIdx]) renderSpatialDock(prods[arcIdx]);
        });

        document.getElementById("dock-add-btn").addEventListener("click", function (e) {
          const id = e.currentTarget.dataset.productId;
          if (id) addToCart(id, dockSize);
        });

        document.getElementById("dock-mpesa-btn").addEventListener("click", function (e) {
          const id = e.currentTarget.dataset.productId;
          if (id && addToCart(id, dockSize)) {
            openMpesaModal();
          }
        });
      }

      loadSavedState();
      /* ==================== PRODUCTION CLOUD SYNC (SUPABASE + DARAJA M-PESA) ==================== */
      async function syncFromSupabase() {
        if (!isCloudConfigured || !supabase) return;
        try {
          const { data: prods } = await supabase
            .from("products")
            .select("*")
            .order("created_at", { ascending: false });
          if (Array.isArray(prods) && prods.length > 0) {
            state.products = prods.map(function (row) {
              return {
                id: row.id,
                name: row.name,
                price: row.price,
                category: row.category,
                color: row.color || "Black",
                seller: row.seller || "Offcut Nairobi",
                sizes: Array.isArray(row.sizes) && row.sizes.length ? row.sizes : ["S", "M", "L", "XL"],
                stock: row.stock,
                description: row.description || "",
                image: row.image_url,
                backImage: row.back_image_url || null
              };
            });
            renderBuyerView();
          }

          const { data: sessionData } = await supabase.auth.getSession();
          const authUser = sessionData && sessionData.session && sessionData.session.user;
          if (authUser && authUser.email) {
            const isSeller = authUser.email.toLowerCase() === SELLER_EMAIL;
            state.user = {
              name: (authUser.user_metadata && authUser.user_metadata.full_name) || authUser.email.split("@")[0],
              email: authUser.email.toLowerCase(),
              phone: (authUser.user_metadata && authUser.user_metadata.phone) || "",
              isSeller: isSeller
            };
            state.sellerUnlocked = isSeller;
            updateAccountUI();
          }

          const { data: cloudOrders, error: ordersErr } = await supabase
            .from("orders")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(100);
          if (!ordersErr && Array.isArray(cloudOrders) && (cloudOrders.length > 0 || state.sellerUnlocked)) {
            state.orders = cloudOrders.map(function (o) {
              return {
                id: o.id,
                receipt: o.receipt || "PENDING",
                buyerEmail: o.buyer_email || "",
                phone: o.phone || "",
                location: o.location || "Nairobi CBD",
                delivery: o.delivery || "CBD Pickup (Free)",
                items: Array.isArray(o.items) ? o.items : [],
                total: o.total || 0,
                status: o.status || "Pending",
                time: o.created_at ? new Date(o.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : ""
              };
            });
            if (state.mode === "seller") renderSellerDashboard();
          }
        } catch (err) {
          console.warn("Cloud sync skipped:", err);
        }
      }

      async function saveProductToCloud(product) {
        if (!isCloudConfigured || !supabase) return;
        try {
          const imageUrl = product.image && product.image.startsWith("data:")
            ? await uploadGarmentBlob(product.image, "front")
            : product.image;
          const backUrl = product.backImage && product.backImage.startsWith("data:")
            ? await uploadGarmentBlob(product.backImage, "back")
            : product.backImage || null;
          const { data, error } = await supabase
            .from("products")
            .insert({
              name: product.name,
              price: product.price,
              category: product.category,
              color: product.color || "Black",
              seller: product.seller || "Offcut Nairobi",
              sizes: product.sizes,
              stock: product.stock,
              description: product.description || "",
              image_url: imageUrl,
              back_image_url: backUrl
            })
            .select()
            .single();
          if (error) throw error;
          if (data && data.id) {
            product.id = data.id;
            product.image = imageUrl;
            product.backImage = backUrl;
            persistState();
            renderSellerDashboard();
            renderBuyerView();
            showToast("Synced to Cloud — now visible on all phones!", "mpesa");
          }
        } catch (err) {
          console.error("Cloud product save failed:", err);
          showToast("Cloud sync error: " + (err && err.message ? err.message : "Sign out and sign in with your Supabase password."));
        }
      }

      async function updateProductInCloud(product) {
        if (!isCloudConfigured || !supabase || !product || !product.id) return;
        if (!/^[0-9a-f-]{36}$/i.test(String(product.id))) return;
        try {
          await supabase
            .from("products")
            .update({
              price: product.price,
              category: product.category,
              stock: product.stock
            })
            .eq("id", product.id);
        } catch (err) {
          console.warn("Cloud update skipped:", err);
        }
      }

      async function deleteProductInCloud(productId) {
        if (!isCloudConfigured || !supabase || !productId) return;
        if (!/^[0-9a-f-]{36}$/i.test(String(productId))) return;
        try {
          await supabase.from("products").delete().eq("id", productId);
        } catch (err) {
          console.warn("Cloud delete skipped:", err);
        }
      }

      async function triggerLiveMpesaStkPush(phone, total, location, delivery, items) {
        try {
          const resp = await fetch("/api/mpesa/stkpush", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone: phone,
              amount: total,
              location: location,
              delivery: delivery,
              items: items,
              buyerEmail: (state.user && state.user.email) || ""
            })
          });
          const data = await resp.json();
          if (resp.ok && data.ok) {
            showToast(data.customerMessage || "Check your phone for the M-Pesa PIN prompt!", "mpesa");
            return data.checkoutRequestId;
          }
        } catch (_e) {
          // Falls back seamlessly to interactive demo STK prompt if Daraja env vars are not set yet
        }
        return null;
      }

      window.__offcutCloud = { syncFromSupabase, saveProductToCloud, triggerLiveMpesaStkPush };

      async function handlePaystackReturn() {
        const params = new URLSearchParams(window.location.search);
        const ref = params.get("paystack_ref") || params.get("reference") || params.get("trxref");
        if (!ref) return;

        try {
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (_e) {}

        showToast("Verifying M-Pesa payment with Paystack...", "mpesa");
        try {
          const res = await fetch("/api/paystack/verify?reference=" + encodeURIComponent(ref));
          const data = await res.json();
          if (!res.ok || !data.verified) {
            showToast((data && (data.message || data.error)) || "Payment was not completed.");
            return;
          }

          let pending = null;
          try {
            pending = JSON.parse(sessionStorage.getItem("offcut_pending_paystack") || "null");
            sessionStorage.removeItem("offcut_pending_paystack");
          } catch (_e) {}

          const meta = data.metadata || {};
          const phone = (pending && pending.phone) || meta.phone || "";
          const email = (pending && pending.email) || (state.user && state.user.email) || "";
          const location = (pending && pending.location) || meta.location || "Nairobi CBD";
          const deliveryLabel = (pending && pending.delivery) || meta.delivery || "CBD Pickup (Free)";
          const orderItems = (pending && pending.items) || (Array.isArray(meta.items) ? meta.items : []);
          const total = data.amount || (pending && pending.total) || 0;

          const verifiedOrder = {
            id: "PS-" + Date.now(),
            receipt: data.reference || ref,
            buyerEmail: email,
            phone: phone,
            location: location,
            delivery: deliveryLabel,
            items: orderItems,
            total: total,
            status: "Paid",
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          };

          if (isCloudConfigured && supabase) {
            try {
              const { error } = await supabase.from("orders").insert({
                receipt: verifiedOrder.receipt,
                buyer_email: verifiedOrder.buyerEmail,
                phone: verifiedOrder.phone,
                location: verifiedOrder.location,
                delivery: verifiedOrder.delivery,
                items: verifiedOrder.items,
                total: verifiedOrder.total,
                status: "Pending"
              });
              if (error) {
                console.error("Paystack cloud order insert error:", error);
              }
            } catch (_e) {}
          }

          // Deduct stock locally and in cloud (if seller is signed in)
          orderItems.forEach(function (item) {
            const prod = state.products.find(function (p) {
              return (item.productId && String(p.id) === String(item.productId)) || p.name === item.name;
            });
            if (prod) {
              prod.stock = Math.max(0, Number(prod.stock || 0) - Number(item.qty || 1));
              updateProductInCloud(prod);
            }
          });

          state.orders.unshift(verifiedOrder);
          state.cart = [];
          persistState();
          renderCart();
          renderBuyerView();
          if (state.mode === "seller") renderSellerDashboard();

          const itemsSummary = orderItems.map(function (i) { return i.qty + "x " + i.name + " (" + i.size + ")"; }).join(", ");
          const waText = encodeURIComponent(
            "Hi Offcut! I just completed an Instant M-Pesa payment via Paystack.\n" +
            "Ref: " + verifiedOrder.receipt + "\n" +
            "Total: " + formatKES(total) + "\n" +
            "Items: " + itemsSummary + "\n" +
            "Delivery: " + deliveryLabel + " — " + location + "\n" +
            "Phone: " + phone
          );

          document.getElementById("mpesa-modal").classList.remove("hidden");
          setMpesaResultScreen({
            verified: true,
            code: verifiedOrder.receipt,
            phone: phone || "Verified via Paystack",
            total: total,
            waHref: "https://wa.me/" + WHATSAPP_PHONE + "?text=" + waText,
            message: "Your M-Pesa payment (" + verifiedOrder.receipt + ") has been verified by Paystack. Tap below to message Offcut Nairobi on WhatsApp for delivery coordination."
          });
          showToast("Payment verified (" + verifiedOrder.receipt + ")!", "mpesa");
          await syncFromSupabase();
        } catch (err) {
          console.error("Paystack verify error:", err);
          showToast("Could not verify payment. Contact seller on WhatsApp.");
        }
      }

      bindEvents();
      initSpatialHero();
      updateAccountUI();
      renderCart();
      renderBuyerView();
      syncFromSupabase().then(function () {
        handlePaystackReturn();
      });

      document.getElementById("tab-buyer-showroom").addEventListener("click", function () { setBuyerTab("showroom"); });
      document.getElementById("tab-buyer-shopall").addEventListener("click", function () { setBuyerTab("shopall"); });
      document.getElementById("shopall-cat-bar").addEventListener("click", function (e) {
        const btn = e.target.closest("[data-shopall-cat]");
        if (!btn) return;
        state.category = btn.dataset.shopallCat;
        arcIdx = 0;
        renderBuyerView();
      });



      /* Magnetic Cursor Ring + Garment-Synced Mood Spotlight (60fps GPU, zero lag) */
      (function initMagneticCursor() {
        const orb = document.getElementById("cursor-glow-orb");
        const ring = document.getElementById("cursor-ring");
        const dot = document.getElementById("cursor-dot");
        if (!orb || !ring || !dot) return;

        let targetX = window.innerWidth * 0.5;
        let targetY = window.innerHeight * 0.4;
        let orbX = targetX, orbY = targetY;
        let ringX = targetX, ringY = targetY;
        let rafId = null;

        function animate() {
          orbX += (targetX - orbX) * 0.09;
          orbY += (targetY - orbY) * 0.09;
          ringX += (targetX - ringX) * 0.22;
          ringY += (targetY - ringY) * 0.22;

          orb.style.transform = "translate3d(" + orbX.toFixed(1) + "px, " + orbY.toFixed(1) + "px, 0)";
          ring.style.transform = "translate3d(" + ringX.toFixed(1) + "px, " + ringY.toFixed(1) + "px, 0)";
          dot.style.transform = "translate3d(" + targetX.toFixed(1) + "px, " + targetY.toFixed(1) + "px, 0)";

          if (Math.abs(targetX - orbX) > 0.4 || Math.abs(targetY - orbY) > 0.4 || Math.abs(targetX - ringX) > 0.4 || Math.abs(targetY - ringY) > 0.4) {
            rafId = window.requestAnimationFrame(animate);
          } else {
            rafId = null;
          }
        }

        window.addEventListener("pointermove", function (e) {
          if (state.mode !== "buyer" || e.pointerType === "touch") return;
          targetX = e.clientX;
          targetY = e.clientY;
          ring.classList.add("is-visible");
          dot.classList.add("is-visible");
          const overInteractive = Boolean(e.target && e.target.closest("button, a, .arc-card, .product-card, input, select"));
          ring.classList.toggle("is-hovering", overInteractive);
          if (!rafId) rafId = window.requestAnimationFrame(animate);
        }, { passive: true });

        document.addEventListener("pointerleave", function () {
          ring.classList.remove("is-visible");
          dot.classList.remove("is-visible");
        });
      })();
    })();