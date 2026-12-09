/** Estoque zerado com "mostrar como esgotado" (0252): o item fica na vitrine, apagado, e não abre. */
export function SeloEsgotado({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex h-[20px] w-fit items-center whitespace-nowrap rounded-[6px] bg-[#4B5563] px-[6px] text-[11px] font-semibold leading-[20px] text-white ${className}`} data-testid="selo-esgotado">
      Esgotado
    </span>
  )
}
