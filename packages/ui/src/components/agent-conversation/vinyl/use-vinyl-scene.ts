import { type RefObject, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../../hooks/use-persist-callback';
import recordMaterial from './assets/carousel-record-material.png';
import type { AgentGuiHeroCarouselScene } from './carousel-scene';
import { decodeVinylImage, vinylRecords } from './vinyl-assets';

export function useVinylScene(
  stageRef: RefObject<HTMLFieldSetElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  selected: number,
  onSettle: (index: number) => void,
) {
  const sceneRef = useRef<AgentGuiHeroCarouselScene | null>(null);
  const [rendered, setRendered] = useState(false);
  const currentIndex = usePersistCallback(() => selected);
  const select = usePersistCallback(onSettle);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) {
      return;
    }
    let disposed = false;
    let resize: ResizeObserver | undefined;
    void Promise.all([
      import('./carousel-scene'),
      Promise.all(vinylRecords.map((record) => decodeVinylImage(record.cover))),
      Promise.all(vinylRecords.map((record) => decodeVinylImage(record.label))),
      decodeVinylImage(recordMaterial),
    ])
      .then(
        ([
          { AgentGuiHeroCarouselScene },
          loadedCoverImages,
          loadedImages,
          loadedRecordMaterial,
        ]) => {
          if (disposed) {
            return;
          }
          const renderer = AgentGuiHeroCarouselScene.create({
            canvas,
            items: vinylRecords.map(() => ({})),
            loadedCoverImages,
            loadedImages,
            loadedRecordMaterial,
            loadedBadgeImages: [],
            onSettle: select,
          });
          if (renderer) {
            sceneRef.current = renderer;
            renderer.moveTo(currentIndex(), false);
            const fit = () => renderer.setSize(stage.clientWidth, stage.clientHeight);
            fit();
            resize = new ResizeObserver(fit);
            resize.observe(stage);
            setRendered(true);
          }
        },
      )
      .catch(() => {
        // The original cover images remain selectable if the WebGL scene fails to load.
      });
    return () => {
      disposed = true;
      resize?.disconnect();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [stageRef, canvasRef]);

  return { sceneRef, rendered };
}
