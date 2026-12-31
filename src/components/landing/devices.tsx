import Image, { type StaticImageData } from "next/image";
import agenda from "./telas/agenda.webp";
import agendar from "./telas/agendar.webp";

/** As duas pontas do sistema: a agenda no notebook do consultório e a página de agendamento no celular do paciente. */
export function Devices() {
  return (
    <div className="relative pb-6 sm:pb-10">
      <div className="mr-[6%] sm:mr-[9%]">
        <div className="rounded-t-[0.9rem] bg-[#1d2423] p-[1.6%] pb-[2%] shadow-[inset_0_0_0_1px_#4b5755] sm:rounded-t-[1.4rem]">
          <div className="mx-auto mb-[1.2%] h-1 w-1 rounded-full bg-[#4b5755] sm:h-1.5 sm:w-1.5" />
          <Image
            src={agenda}
            alt="Agenda do dia no computador, com três dentistas lado a lado, cada um com sua cor, sua sala e seu horário de atendimento"
            preload
            sizes="(min-width: 1152px) 960px, 90vw"
            className="w-full rounded-[3px]"
          />
        </div>
        <div className="relative -mx-[5%] h-3 rounded-t-sm rounded-b-2xl bg-linear-to-b from-[#dfe5e4] via-[#b4bfbd] to-[#7f8c8a] shadow-[0_22px_30px_-14px_rgba(18,49,46,0.55)] sm:h-5 sm:rounded-b-3xl">
          <div className="mx-auto h-1 w-[16%] rounded-b-md bg-[#93a09e] sm:h-2" />
        </div>
      </div>
      <div className="absolute right-0 bottom-0 w-[25%] rounded-[1rem] bg-[#1d2423] p-[1.3%] shadow-[inset_0_0_0_1px_#5d6967,0_24px_36px_-12px_rgba(18,49,46,0.6)] sm:w-[22%] sm:rounded-[2rem] sm:p-[0.9%]">
        <Image
          src={agendar}
          alt="Página do consultório no celular do paciente, com escolha de profissional, dia e horário"
          sizes="(min-width: 1152px) 240px, 25vw"
          className="w-full rounded-[0.75rem] sm:rounded-[1.5rem]"
        />
      </div>
    </div>
  );
}

/** Uma tela do sistema, sem moldura de aparelho. */
export function Screen({ src, alt, sizes, className = "" }: { src: StaticImageData; alt: string; sizes: string; className?: string }) {
  return <Image src={src} alt={alt} sizes={sizes} className={`w-full rounded-xl border border-slate-300 bg-white ${className}`} />;
}
