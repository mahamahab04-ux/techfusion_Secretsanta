import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Star,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PARTS_CATALOG } from '../data/partsCatalog';
import type { PartsOrder, PartTier, SparePartProduct } from '../types';
import { createOrder, linkOrderToClaim } from '../services/db';
import { cn, formatINR } from '../utils/format';

export const PartsPage: React.FC = () => {
  const {
    authUser,
    profile,
    activeVehicle,
    activeClaimForFlow,
    selectedMechanicForClaim,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    cartCount,
    cartTotalInr,
    orders,
    notify,
  } = useApp();

  const [queryText, setQueryText] = useState('');
  const [selectedTierFilter, setSelectedTierFilter] = useState<PartTier>('oem');
  const [onlyMyVehicle, setOnlyMyVehicle] = useState(false);
  const [detailProduct, setDetailProduct] = useState<SparePartProduct | null>(null);
  const [modalImgIdx, setModalImgIdx] = useState(0);
  const [cardImgIdxMap, setCardImgIdxMap] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'mechanic' | 'home'>('mechanic');
  const [placingOrder, setPlacingOrder] = useState(false);

  const recommendedProducts = useMemo(() => {
    if (!activeClaimForFlow?.damageItems?.length) return [];
    const ids = new Set(activeClaimForFlow.damageItems.map((d) => d.partId));
    return PARTS_CATALOG.filter((p) => ids.has(p.partId));
  }, [activeClaimForFlow]);

  const filteredProducts = useMemo(
    () =>
      PARTS_CATALOG.filter((p) => {
        if (onlyMyVehicle && activeVehicle && !p.vehicleTypes.includes(activeVehicle.vehicleType)) return false;
        if (queryText.trim()) {
          const q = queryText.toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [onlyMyVehicle, activeVehicle, queryText]
  );

  const gstInr = Math.round(cartTotalInr * 0.18);
  const shippingInr = cartTotalInr > 10000 || cartTotalInr === 0 ? 0 : 250;
  const grandTotal = cartTotalInr + gstInr + shippingInr;

  const setCardImg = (productId: string, idx: number) => {
    setCardImgIdxMap((prev) => ({ ...prev, [productId]: (idx + 3) % 3 }));
  };

  const handleCheckout = async () => {
    if (!authUser || !cart.length) return;
    setPlacingOrder(true);
    try {
      const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`;
      const order: PartsOrder = {
        id: orderId,
        ownerId: authUser.uid,
        claimId: activeClaimForFlow?.id,
        items: cart.map((c) => ({
          productId: c.product.id,
          name: c.product.name,
          tier: c.tier,
          unitPriceInr: c.product.tiers[c.tier].priceInr,
          quantity: c.quantity,
          brand: c.product.tiers[c.tier].brand,
        })),
        subtotalInr: cartTotalInr,
        gstInr,
        shippingInr,
        totalInr: grandTotal,
        deliveryMode,
        deliveryAddress:
          deliveryMode === 'mechanic' && selectedMechanicForClaim
            ? `${selectedMechanicForClaim.name}, ${selectedMechanicForClaim.address}`
            : `${profile?.address || 'Registered address'}, ${profile?.city || ''}`,
        mechanicName: deliveryMode === 'mechanic' ? selectedMechanicForClaim?.name : undefined,
        status: 'placed',
        createdAt: new Date().toISOString(),
      };
      await createOrder(authUser.uid, order);
      if (activeClaimForFlow?.id) {
        try {
          await linkOrderToClaim(activeClaimForFlow.id, orderId);
        } catch {
          // ignore if claim already moved past owner-editable status
        }
      }
      clearCart();
      setCartOpen(false);
      notify(`Order ${orderId} placed!`, 'Invoice linked to your claim.', 'success');
    } catch (err) {
      notify('Order failed', err instanceof Error ? err.message : 'Unable to place order', 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold-700">
            3-Angle Studio Verified · Genuine & Certified
          </p>
          <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white lg:text-3xl">
            Atelier Spare Parts Store
          </h1>
          <p className="text-xs text-[#6B6152] dark:text-slate-400">
            Every part includes 3 studio photos, HSN/GST code, IMT depreciation schedule & OEM tier comparison.
          </p>
        </div>
        <button onClick={() => setCartOpen(true)} className="gold-gradient flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-md">
          <ShoppingCart className="h-4 w-4" />
          Cart ({cartCount}) · {formatINR(cartTotalInr)}
        </button>
      </div>

      {recommendedProducts.length > 0 && (
        <div className="rounded-3xl border border-[#E6D9BD] bg-gradient-to-r from-[#FFFDF8] to-[#F4EBD6] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-gold-600" />
              <div>
                <h3 className="text-sm font-extrabold text-onyx-900">Recommended for Claim {activeClaimForFlow?.id}</h3>
                <p className="text-xs text-[#6B6152]">Auto-matched to your exterior, interior & engine-bay survey findings.</p>
              </div>
            </div>
            <button onClick={() => recommendedProducts.forEach((p) => addToCart(p, selectedTierFilter))} className="gold-gradient rounded-xl px-4 py-2 text-xs font-bold text-white">
              Add All ({recommendedProducts.length})
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recommendedProducts.map((prod) => (
              <div key={prod.id} className="flex items-center gap-3 rounded-2xl border border-[#E6D9BD] bg-white p-2.5 shadow-sm">
                <img src={prod.images[0].url} alt={prod.name} className="h-14 w-14 rounded-xl border border-[#EAE1CC] object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-onyx-900">{prod.name}</p>
                  <p className="font-mono text-xs font-bold text-gold-700">{formatINR(prod.tiers[selectedTierFilter].priceInr)}</p>
                </div>
                <button onClick={() => addToCart(prod, selectedTierFilter)} className="shrink-0 rounded-lg bg-gold-600 px-3 py-1.5 text-[11px] font-bold text-white">+ Add</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-gold-600" />
          <input value={queryText} onChange={(e) => setQueryText(e.target.value)} placeholder="Search bumper, headlight, airbag, radiator, windshield, EV shield…" className="app-input w-full rounded-xl py-2.5 pl-10 pr-4 text-sm" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['oem', 'aftermarket', 'refurbished'] as PartTier[]).map((t) => (
            <button
              key={t}
              onClick={() => setSelectedTierFilter(t)}
              className={cn(
                'rounded-xl px-3.5 py-2 text-xs font-bold uppercase transition',
                selectedTierFilter === t ? 'gold-gradient text-white shadow-sm' : 'border border-[#EAE1CC] bg-white text-[#5C5346] hover:bg-ivory-100'
              )}
            >
              {t}
            </button>
          ))}
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#EAE1CC] bg-white px-3 py-2 text-xs font-semibold text-onyx-900">
            <input type="checkbox" checked={onlyMyVehicle} onChange={(e) => setOnlyMyVehicle(e.target.checked)} className="accent-[#B88A3B]" />
            Only {activeVehicle?.vehicleType.toUpperCase()}
          </label>
        </div>
      </div>

      {/* Product Cards with Interactive 3-Photo Studio Gallery */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredProducts.map((product) => {
          const activeImgIdx = cardImgIdxMap[product.id] ?? 0;
          const activeImg = product.images[activeImgIdx];
          const tierData = product.tiers[selectedTierFilter];
          return (
            <div key={product.id} className="panel-card flex flex-col justify-between overflow-hidden rounded-3xl">
              {/* 3-Photo Interactive Stage */}
              <div className="border-b border-[#EFE7D5] bg-white p-3">
                <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[#F0E8D7] bg-white">
                  <img
                    src={activeImg.url}
                    alt={`${product.name} - ${activeImg.angle}`}
                    onClick={() => {
                      setDetailProduct(product);
                      setModalImgIdx(activeImgIdx);
                    }}
                    className="h-full w-full cursor-pointer object-contain p-3 transition duration-300 hover:scale-105"
                  />
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-onyx-900/85 px-2.5 py-0.5 text-[10px] font-bold text-gold-200">
                    {activeImg.angle} · {activeImgIdx + 1}/3
                  </span>
                  <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full border border-[#EAE1CC] bg-white/95 px-2 py-0.5 text-[10px] font-bold text-amber-600 shadow-sm">
                    <Star className="h-3 w-3 fill-amber-400" /> {product.rating}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCardImg(product.id, activeImgIdx - 1)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full border border-[#EAE1CC] bg-white/90 p-1 text-onyx-900 shadow hover:bg-gold-100"
                    title="Previous photo"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardImg(product.id, activeImgIdx + 1)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-[#EAE1CC] bg-white/90 p-1 text-onyx-900 shadow hover:bg-gold-100"
                    title="Next photo"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* 3 Thumbnail Selectors */}
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {product.images.map((im, i) => (
                    <button
                      key={im.angle}
                      type="button"
                      onClick={() => setCardImg(product.id, i)}
                      className={cn(
                        'overflow-hidden rounded-xl border bg-white p-1 text-center transition',
                        i === activeImgIdx ? 'border-gold-500 ring-2 ring-gold-300/60' : 'border-[#EAE1CC] opacity-75 hover:opacity-100'
                      )}
                    >
                      <img src={im.url} alt={im.angle} className="h-12 w-full rounded-lg object-contain" />
                      <p className="mt-0.5 truncate text-[9px] font-bold text-[#5C5346]">{im.angle}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-gold-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-gold-800">{product.category}</span>
                    <span className="font-mono text-[10px] font-semibold text-[#8C7E68]">HSN {product.hsnCode}</span>
                  </div>
                  <h3 className="mt-2 text-base font-extrabold text-onyx-900 dark:text-white">{product.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C5346]">{activeImg.caption}</p>

                  {/* Top 3 Quick Specs */}
                  <div className="mt-3 grid grid-cols-2 gap-1.5 text-[10px]">
                    {product.specs.slice(0, 4).map((sp) => (
                      <div key={sp.label} className="rounded-lg bg-[#FCF9F2] px-2 py-1 border border-[#EFE7D5]">
                        <span className="text-[#8C7E68]">{sp.label}: </span>
                        <span className="font-bold text-onyx-900">{sp.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 border-t border-[#EFE7D5] pt-3.5">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-emerald-700">{tierData.brand} · {tierData.warrantyMonths}m Warranty</p>
                      <p className="font-mono text-2xl font-extrabold text-onyx-900 dark:text-white">{formatINR(tierData.priceInr)}</p>
                    </div>
                    <button
                      onClick={() => {
                        setDetailProduct(product);
                        setModalImgIdx(activeImgIdx);
                      }}
                      className="flex items-center gap-1 rounded-lg border border-[#DDD0B5] bg-white px-2.5 py-1.5 text-[11px] font-bold text-onyx-900 hover:bg-gold-100"
                    >
                      <Info className="h-3.5 w-3.5 text-gold-600" />
                      Details
                    </button>
                  </div>
                  <button
                    onClick={() => addToCart(product, selectedTierFilter)}
                    className="gold-gradient mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" /> Add {selectedTierFilter.toUpperCase()} to Cart
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {orders.length > 0 && (
        <div className="panel-card rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-extrabold text-onyx-900">Your Parts Orders ({orders.length})</h3>
          <div className="space-y-2">
            {orders.slice(0, 4).map((o) => (
              <div key={o.id} className="surface-card flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-xs">
                <div><span className="font-mono font-bold text-onyx-900">{o.id}</span><span className="ml-2 text-[#6B6152]">{o.items.length} item(s) · {o.deliveryMode === 'mechanic' ? `Ship to ${o.mechanicName || 'Garage'}` : 'Home Delivery'}</span></div>
                <div className="flex items-center gap-3"><span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">{o.status}</span><span className="font-mono font-bold text-onyx-900">{formatINR(o.totalInr)}</span></div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full 3-Photo Details + Technical Specs + 3-Tier Pricing Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-onyx-950/65 p-4 backdrop-blur-sm">
          <div className="panel-card max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <span className="rounded-full bg-gold-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-gold-800">{detailProduct.category} · SKU {detailProduct.sku}</span>
                <h3 className="mt-1.5 font-display text-2xl font-bold text-onyx-900">{detailProduct.name}</h3>
              </div>
              <button onClick={() => setDetailProduct(null)} className="rounded-lg p-1.5 text-[#6B6152] hover:bg-ivory-200"><X className="h-5 w-5" /></button>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="aspect-square overflow-hidden rounded-2xl border border-[#EAE1CC] bg-white p-4">
                  <img src={detailProduct.images[modalImgIdx].url} alt="" className="h-full w-full object-contain" />
                </div>
                <p className="mt-2 text-center text-xs font-medium text-[#5C5346]">{detailProduct.images[modalImgIdx].caption}</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {detailProduct.images.map((im, idx) => (
                    <button key={im.angle} onClick={() => setModalImgIdx(idx)} className={cn('overflow-hidden rounded-xl border bg-white p-1', modalImgIdx === idx ? 'border-gold-500 ring-2 ring-gold-300' : 'border-[#EAE1CC]')}>
                      <img src={im.url} alt={im.angle} className="h-14 w-full object-contain" />
                      <span className="text-[9px] font-bold text-[#5C5346]">{im.angle}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 md:col-span-7">
                <p className="text-xs leading-relaxed text-[#4A4135]">{detailProduct.description}</p>

                <div className="rounded-2xl border border-[#EAE1CC] bg-[#FCF9F2] p-4">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-gold-700">Technical & Insurance Specs</p>
                  <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    {detailProduct.specs.map((s) => (
                      <div key={s.label} className="flex justify-between gap-2 border-b border-[#EFE7D5] pb-1">
                        <span className="text-[#6B6152]">{s.label}</span>
                        <span className="font-bold text-onyx-900 text-right">{s.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(['oem', 'aftermarket', 'refurbished'] as PartTier[]).map((tier) => {
                    const t = detailProduct.tiers[tier];
                    return (
                      <div key={tier} className="surface-card flex flex-col justify-between rounded-2xl p-3">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase text-gold-700">{tier}</span>
                          <p className="font-mono text-xl font-extrabold text-onyx-900">{formatINR(t.priceInr)}</p>
                          <p className="text-[11px] font-semibold text-[#4A4135]">{t.brand}</p>
                          <p className="mt-1 text-[10px] text-[#6B6152]">{t.warrantyMonths}m warranty · {t.deliveryDays}d ETA</p>
                        </div>
                        <button onClick={() => { addToCart(detailProduct, tier); setDetailProduct(null); }} className="gold-gradient mt-3 w-full rounded-xl py-2 text-[11px] font-bold text-white">Select</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Cart */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-onyx-950/50 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-md flex-col border-l border-[#E6D9BD] bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-onyx-900">Parts Cart ({cartCount})</h3>
              <button onClick={() => setCartOpen(false)} className="rounded-lg p-1 text-[#6B6152] hover:bg-ivory-200"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto">
              {cart.map((item) => (
                <div key={`${item.product.id}-${item.tier}`} className="surface-card flex gap-3 rounded-2xl p-3">
                  <img src={item.product.images[0].url} alt="" className="h-14 w-14 rounded-xl border border-[#EAE1CC] bg-white object-contain p-1" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div><p className="text-xs font-bold text-onyx-900">{item.product.name}</p><p className="text-[10px] font-bold uppercase text-gold-700">{item.tier}</p></div>
                      <button onClick={() => removeFromCart(item.product.id, item.tier)} className="text-[#8C7E68] hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2 rounded-lg border border-[#EAE1CC] bg-white p-0.5">
                        <button onClick={() => updateCartQty(item.product.id, item.tier, item.quantity - 1)} className="rounded p-1 hover:bg-ivory-100"><Minus className="h-3 w-3" /></button>
                        <span className="w-5 text-center font-mono text-xs font-bold">{item.quantity}</span>
                        <button onClick={() => updateCartQty(item.product.id, item.tier, item.quantity + 1)} className="rounded p-1 hover:bg-ivory-100"><Plus className="h-3 w-3" /></button>
                      </div>
                      <span className="font-mono text-xs font-extrabold text-onyx-900">{formatINR(item.product.tiers[item.tier].priceInr * item.quantity)}</span>
                    </div>
                  </div>
                </div>
              ))}
              {!cart.length && <p className="py-16 text-center text-sm text-[#6B6152]">Your cart is empty.</p>}
            </div>
            {cart.length > 0 && (
              <div className="mt-4 space-y-3 border-t border-[#EAE1CC] pt-4">
                <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                  <button onClick={() => setDeliveryMode('mechanic')} className={cn('flex flex-col items-center gap-1 rounded-xl border p-2.5', deliveryMode === 'mechanic' ? 'border-gold-500 bg-gold-100 text-gold-800' : 'border-[#EAE1CC] text-[#6B6152]')}><Truck className="h-4 w-4" /><span>To Selected Garage</span></button>
                  <button onClick={() => setDeliveryMode('home')} className={cn('flex flex-col items-center gap-1 rounded-xl border p-2.5', deliveryMode === 'home' ? 'border-gold-500 bg-gold-100 text-gold-800' : 'border-[#EAE1CC] text-[#6B6152]')}><CheckCircle2 className="h-4 w-4" /><span>My Address</span></button>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-[#6B6152]"><span>Subtotal</span><span className="font-mono font-bold text-onyx-900">{formatINR(cartTotalInr)}</span></div>
                  <div className="flex justify-between text-[#6B6152]"><span>GST (18%)</span><span className="font-mono font-bold text-onyx-900">{formatINR(gstInr)}</span></div>
                  <div className="flex justify-between text-[#6B6152]"><span>Shipping</span><span className="font-mono font-bold text-onyx-900">{shippingInr === 0 ? 'FREE' : formatINR(shippingInr)}</span></div>
                  <div className="flex justify-between border-t border-[#EAE1CC] pt-2 text-sm font-extrabold text-onyx-900"><span>Total Payable</span><span className="font-mono">{formatINR(grandTotal)}</span></div>
                </div>
                <button onClick={handleCheckout} disabled={placingOrder} className="gold-gradient w-full rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50">
                  {placingOrder ? 'Placing Order…' : 'Place Order & Attach Invoice'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
