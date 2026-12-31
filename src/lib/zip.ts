import { crc32 } from "node:zlib";

export type ZipFile = { name: string; date: Date; data: Uint8Array };

/** Data e hora no formato do ZIP (DOS), que começa em 1980 e conta de 2 em 2 segundos. */
function dosDate(d: Date): { time: number; day: number } {
  return {
    time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1),
    day: ((Math.max(d.getUTCFullYear(), 1980) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  };
}

/**
 * Monta um ZIP enquanto envia, com um arquivo de cada vez na memória. Não comprime: imagem e PDF já vêm comprimidos.
 * Serve até 4 GB e 65 mil arquivos, bem acima do tamanho de cada parte da exportação.
 */
export function zipStream(files: AsyncGenerator<ZipFile>): ReadableStream<Uint8Array> {
  const directory: Buffer[] = [];
  let offset = 0;
  return new ReadableStream({
    async pull(controller) {
      try {
        const { value: file, done } = await files.next();
        if (done) {
          const list = Buffer.concat(directory);
          const end = Buffer.alloc(22);
          end.writeUInt32LE(0x06054b50, 0);
          end.writeUInt16LE(directory.length, 8);
          end.writeUInt16LE(directory.length, 10);
          end.writeUInt32LE(list.length, 12);
          end.writeUInt32LE(offset, 16);
          controller.enqueue(Buffer.concat([list, end]));
          controller.close();
          return;
        }
        const name = Buffer.from(file.name, "utf8");
        const { time, day } = dosDate(file.date);
        // Campos iguais no cabeçalho do arquivo e no índice do final.
        const common = Buffer.alloc(26);
        common.writeUInt16LE(20, 0); // versão mínima para abrir
        common.writeUInt16LE(0x0800, 2); // nomes em UTF-8
        common.writeUInt16LE(time, 6);
        common.writeUInt16LE(day, 8);
        common.writeUInt32LE(crc32(file.data), 10);
        common.writeUInt32LE(file.data.length, 14);
        common.writeUInt32LE(file.data.length, 18);
        common.writeUInt16LE(name.length, 22);

        const signature = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
        const tail = Buffer.alloc(14);
        tail.writeUInt32LE(offset, 10);
        directory.push(Buffer.concat([Buffer.from([0x50, 0x4b, 0x01, 0x02, 20, 0]), common, tail, name]));
        offset += 30 + name.length + file.data.length;
        controller.enqueue(Buffer.concat([signature, common, name]));
        controller.enqueue(file.data);
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      await files.return(undefined);
    },
  });
}
