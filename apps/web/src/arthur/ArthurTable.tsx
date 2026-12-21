import { useLayoutEffect, useRef } from 'react';
import { mountArthur } from './arthur.mjs';
import './arthur.css';
import './lake.css';
import './quest-expedition.css';
import './lake-comic.css';
import type {ArthurView, ArthurAction} from '../../../../packages/shared/src/arthur/types.ts';
export type ArthurTableProps = {
  view: ArthurView; dispatch: (action: ArthurAction) => unknown; pending?: boolean; error?: string | null;
  intro?: boolean; presentationVersion?: number; onRematch?: () => unknown; onExit?: () => unknown; connected?: boolean;
};
export default function ArthurTable(props: ArthurTableProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<ReturnType<typeof mountArthur> | null>(null);
  useLayoutEffect(() => {
    if (!host.current) return;
    const instance = mountArthur(host.current);
    api.current = instance;
    return () => { instance.destroy(); api.current = null; };
  }, []);
  useLayoutEffect(() => { api.current?.update(props); }, [props]);
  return <div className="arthur-table-host" ref={host} />;
}
