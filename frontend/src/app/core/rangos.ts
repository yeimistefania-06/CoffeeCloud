export type Preset = 'hoy' | 'mes' | 'anterior';

function aTexto(d: Date): string {
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mes}-${dia}`;
}

/** Rangos de fechas listos para los filtros, en formato AAAA-MM-DD y hora local. */
export function rangoDe(preset: Preset): { desde: string; hasta: string } {
    const h = new Date();
    if (preset === 'hoy') {
        return { desde: aTexto(h), hasta: aTexto(h) };
    }
    if (preset === 'mes') {
        return { desde: aTexto(new Date(h.getFullYear(), h.getMonth(), 1)), hasta: aTexto(h) };
    }
    return {
        desde: aTexto(new Date(h.getFullYear(), h.getMonth() - 1, 1)),
        hasta: aTexto(new Date(h.getFullYear(), h.getMonth(), 0)),
    };
}