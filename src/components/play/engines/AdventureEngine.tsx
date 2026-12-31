import { useRef, useState } from 'react';
import { ArrowRight, Compass, MapPin } from 'lucide-react';
import { AdventureChoice, AdventureGameConfig, GameRunResult } from '../../../types/play';
import { calculateAccuracy } from '../../../utils/playScoring';
import { playSoundCue } from '../../../utils/playSound';

interface AdventureEngineProps {
  config: AdventureGameConfig;
  muted: boolean;
  onComplete: (result: GameRunResult) => void;
}

export function AdventureEngine({ config, muted, onComplete }: AdventureEngineProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [energy, setEnergy] = useState(config.startingEnergy);
  const [score, setScore] = useState(0);
  const [bestChoicesCount, setBestChoicesCount] = useState(0);
  const [pickedChoice, setPickedChoice] = useState<AdventureChoice | null>(null);
  const startedAtRef = useRef<number>(Date.now());

  const totalScenes = config.scenes.length;
  const currentScene = config.scenes[sceneIndex];
  const maxScore = totalScenes * 25;
  const progressPct = Math.round(((sceneIndex + (pickedChoice ? 1 : 0)) / totalScenes) * 100);

  const handleChoose = (choice: AdventureChoice) => {
    if (pickedChoice) return;
    setPickedChoice(choice);
    setScore((prev) => prev + choice.points);
    setEnergy((prev) => Math.max(10, Math.min(100, prev + choice.energyDelta)));
    if (choice.isBest) {
      setBestChoicesCount((prev) => prev + 1);
      playSoundCue('correct', muted);
    } else {
      playSoundCue('wrong', muted);
    }
  };

  const handleContinue = () => {
    if (!pickedChoice) return;
    if (!pickedChoice.nextSceneId || sceneIndex + 1 >= totalScenes) {
      const durationSpentSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      playSoundCue('victory', muted);
      onComplete({
        score,
        maxScore,
        accuracy: calculateAccuracy(score, maxScore),
        durationSpentSec,
        correctCount: bestChoicesCount,
        totalCount: totalScenes,
        summaryText: `${config.victorySummary} (${bestChoicesCount}/${totalScenes} keputusan terbaik).`,
      });
      return;
    }
    const targetIdx = config.scenes.findIndex((s) => s.id === pickedChoice.nextSceneId);
    setSceneIndex(targetIdx >= 0 ? targetIdx : sceneIndex + 1);
    setPickedChoice(null);
    playSoundCue('tap', muted);
  };

  return (
    <div className="space-y-6 tp-fade-in">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-4 text-sm">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#172B59] dark:text-white">
            <Compass className="w-4 h-4 text-[#0891B2] dark:text-[#67E8F9]" />
            {config.characterName}
          </span>
          <span className="text-[#BBD4FF] dark:text-[#263663]" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums font-bold text-[#0891B2] dark:text-[#67E8F9]">
            Skor {score}
          </span>
        </div>

        <div className="flex items-center gap-2.5 text-xs font-bold text-[#172B59] dark:text-white">
          <span>Energi Misi</span>
          <div className="w-24 h-2.5 bg-[#E9EFFB] dark:bg-[#0B132B] rounded-full overflow-hidden border border-[#D9E2F2]/60 dark:border-[#263663]">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${energy}%`,
                backgroundColor: energy >= 50 ? '#06B6D4' : '#8157D9',
              }}
            />
          </div>
          <span className="font-mono tabular-nums">{energy}%</span>
        </div>
      </div>

      <div className="h-2.5 bg-[#E9EFFB] dark:bg-[#0B132B] rounded-full overflow-hidden border border-[#D9E2F2]/60 dark:border-[#263663]">
        <div
          className="h-full bg-[#0891B2] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Adegan Cerita & Pilihan */}
      <div className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-gradient-to-r from-[#0F2744] via-[#172B59] to-[#0E7490] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#A5F3FC]">{currentScene.chapterLabel}</p>
            <h2 className="text-xl font-bold flex items-center gap-2 mt-1">
              <MapPin className="w-4 h-4 text-[#67E8F9]" />
              {currentScene.location}
            </h2>
          </div>
          <span className="text-xs font-medium text-[#E0F2FE]">{config.missionTitle}</span>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <p className="text-base text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
            {currentScene.narrative}
          </p>

          <div className="p-4 rounded-xl bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663]">
            <p className="text-xs font-bold text-[#0891B2] dark:text-[#67E8F9] mb-1">
              Tantangan misi
            </p>
            <p className="text-sm sm:text-base font-bold text-[#172B59] dark:text-white">
              {currentScene.challengePrompt}
            </p>
          </div>

          <div className="space-y-3">
            {currentScene.choices.map((choice) => {
              const isPicked = pickedChoice?.id === choice.id;
              let style =
                'bg-[#FFFFFF] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#172B59] dark:text-white hover:border-[#0891B2] hover:bg-[#0891B2]/5 dark:hover:bg-[#06B6D4]/15 cursor-pointer';
              if (pickedChoice) {
                if (isPicked && choice.isBest) {
                  style =
                    'bg-[#25B98A]/15 dark:bg-[#25B98A]/25 border-[#25B98A] text-[#172B59] dark:text-white';
                } else if (isPicked && !choice.isBest) {
                  style =
                    'bg-[#8157D9]/12 dark:bg-[#8157D9]/20 border-[#8157D9] text-[#172B59] dark:text-white';
                } else {
                  style =
                    'bg-[#F2F5FC] dark:bg-[#0B132B]/70 border-[#D9E2F2] dark:border-[#263663] text-[#1C2435]/45 dark:text-[#9FB0D4]/50';
                }
              }

              return (
                <button
                  key={choice.id}
                  type="button"
                  disabled={Boolean(pickedChoice)}
                  onClick={() => handleChoose(choice)}
                  className={`w-full text-left px-5 py-4 rounded-xl border transition-colors text-sm sm:text-base font-semibold ${style}`}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>

          {pickedChoice && (
            <div className="pt-5 border-t border-[#D9E2F2] dark:border-[#263663] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p
                  className={`text-sm font-bold ${
                    pickedChoice.isBest
                      ? 'text-[#059669] dark:text-[#6EE7B7]'
                      : 'text-[#8157D9] dark:text-[#C4B5FD]'
                  }`}
                >
                  {pickedChoice.isBest
                    ? `Langkah terbaik (+${pickedChoice.points} poin)`
                    : `Dampak tercatat (+${pickedChoice.points} poin)`}
                </p>
                <p className="text-sm text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
                  {pickedChoice.feedback}
                </p>
              </div>
              <button
                type="button"
                onClick={handleContinue}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-sm font-bold text-white bg-[#0891B2] hover:bg-[#0E7490] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                {pickedChoice.nextSceneId ? 'Lanjut ke Lokasi Berikutnya' : 'Selesaikan Misi'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
