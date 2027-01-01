import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { deleteVehicle } from '../services/db';
import { cn, formatDateShort, formatINR } from '../utils/format';
import { PlateBadge } from '../components/common/PlateBadge';
import { VehicleWireframe } from '../components/common/VehicleWireframe';

export const VehiclesPage: React.FC = () => {
  const { authUser, vehicles, activeVehicle, setActiveVehicleId, notify } = useApp();
  const navigate = useNavigate();

  const handleDelete = async (id: string, label: string) => {
    if (!authUser) return;
    if (vehicles.length <= 1) {
      notify('Keep at least one vehicle', 'Add another vehicle first.', 'warning');
      return;
    }
    try {
      await deleteVehicle(authUser.uid, id);
      notify('Vehicle removed', label, 'info');
    } catch (err) {
      notify('Delete failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[1300px] space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white">My Vehicles Garage</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage Cars, Bikes, Lorries, EVs & Autos. Switch active vehicle anytime.
          </p>
        </div>
        <button onClick={() => navigate('/vehicles/new')} className="cobalt-gradient flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-md">
          <Plus className="h-4 w-4" /> Add New Vehicle
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {vehicles.map((v) => {
          const isActive = activeVehicle?.id === v.id;
          return (
            <div key={v.id} className={cn('panel-card flex flex-col justify-between rounded-2xl p-5 transition', isActive && 'ring-2 ring-gold-500')}>
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-white/10 dark:text-slate-300">{v.vehicleType}</span>
                  <PlateBadge plate={v.plateNumber} vehicleType={v.vehicleType} />
                </div>
                <div className="my-3 flex justify-center rounded-2xl bg-[#FCF9F2] py-2 text-slate-700 dark:bg-white/[0.03] dark:text-slate-300">
                  <VehicleWireframe type={v.vehicleType} className="h-20 w-full max-w-[210px]" />
                </div>
                <h3 className="text-base font-extrabold text-onyx-900 dark:text-white">{v.year} {v.make} {v.model}</h3>
                <p className="text-xs text-slate-500">{v.variant} · {v.fuelType} · {v.odometerKm.toLocaleString('en-IN')} km</p>
                <div className="mt-4 space-y-1.5 rounded-xl border border-[#EAE1CC] bg-[#FCF9F2] p-3 text-xs dark:border-white/5 dark:bg-obsidian-950/60">
                  <div className="flex justify-between"><span className="text-slate-500">Insurer</span><span className="font-semibold text-slate-800 dark:text-slate-200">{v.policy.insurer.split(' ')[0]}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">IDV / Plan</span><span className="font-mono font-bold text-onyx-900 dark:text-white">{formatINR(v.policy.idv)} · {v.policy.policyType}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">PUC Valid</span><span className="text-slate-700 dark:text-slate-300">{formatDateShort(v.pucExpiry)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Digital Twin</span><span className="flex items-center gap-1 font-bold text-emerald-600"><ShieldCheck className="h-3.5 w-3.5" /> {v.baselinePhotos.length}/6 hashed</span></div>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => setActiveVehicleId(v.id)}
                  disabled={isActive}
                  className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition', isActive ? 'bg-emerald-100 text-emerald-700' : 'cobalt-gradient text-white')}
                >
                  {isActive ? <><CheckCircle2 className="h-3.5 w-3.5" /> Active</> : 'Set Active'}
                </button>
                <button onClick={() => handleDelete(v.id, `${v.make} ${v.model}`)} className="rounded-xl border border-[#EAE1CC] p-2 text-slate-400 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
