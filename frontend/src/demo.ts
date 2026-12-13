// UI fixtures only. These values are NOT measured or calculated engineering results.
export type Page = 'overview' | 'projects' | 'datasets' | 'geometry' | 'materials' | 'physics' | 'setup' | 'pinn' | 'training' | 'history' | 'simulation' | 'results' | 'validation' | 'scenarios' | 'twin' | 'reports' | 'docs' | 'settings';
export type Config = { material: string; hot: number; ambient: number; coefficient: number; mode: string; epochs: number; learningRate: number; layers: number; neurons: number; points: number };
export const defaults: Config = { material: 'Example nickel alloy', hot: 1200, ambient: 300, coefficient: 100, mode: 'Steady state', epochs: 10000, learningRate: 0.001, layers: 4, neurons: 64, points: 5000 };
export type Project = { id: string; name: string; type: string; status: string };
export const initialProjects: Project[] = [{ id:'demo-1', name:'Turbine blade — thermal study', type:'Heat transfer', status:'Demo' }, {id:'demo-2', name:'2D conduction benchmark', type:'Heat transfer', status:'Demo'}];
export type Run = { id: string; date: string; config: Config };
export function download(name: string, content: string, type='application/json') { const url=URL.createObjectURL(new Blob([content],{type})); const a=document.createElement('a'); a.href=url; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); }
export function readLocal<T>(key:string, fallback:T):T { try {const v=localStorage.getItem(key); return v?JSON.parse(v) as T:fallback;} catch{return fallback;} }
