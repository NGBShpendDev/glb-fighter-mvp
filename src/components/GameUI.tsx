import { P2_CONTROL_OPTIONS } from '../game/ai'
import { STAGE_OPTIONS } from '../game/stages'
import {
  getFighterVisualState,
  getSpriteAnimation,
  getSpriteAnimationConfig,
  SPRITE_ANIMATION_NAMES,
  SPRITE_FIGHTERS,
} from '../game/spriteFighters'
import type { SpriteAnimationName } from '../game/spriteAnimator'
import { ROUNDS_TO_WIN } from '../game/constants'
import type { PlayerId } from '../game/types'
import { useGameStore } from '../store/gameStore'
import { CharacterSelect } from './CharacterSelect'
import { AudioController } from './AudioController'
import { UiAtlasSprite } from './UiAtlasSprite'

const HealthBar = ({ player }: { player: 'p1' | 'p2' }) => {
  const name = useGameStore((state) => state.fighters[player].name)
  const health = useGameStore((state) => state.fighters[player].health)
  const meter = useGameStore((state) => state.fighters[player].meter)
  const specialMove = useGameStore((state) => state.fighters[player].specialMove)
  const spriteDiagnostic = useGameStore((state) => state.spriteDiagnostics[player])
  const wins = useGameStore((state) => state.roundWins[player])
  const status = useGameStore((state) => {
    const fighter = state.fighters[player]
    return fighter.blocking ? 'GUARD' : fighter.hitStun > 0 ? 'STUN' : fighter.cooldown > 0 ? 'RECOVER' : 'READY'
  })
  return (
    <div className={`fighter-hud fighter-hud--${player}`}>
      <div className="fighter-hud__name">
        <span>{player.toUpperCase()}</span>
        {name}
      </div>
      <div className="arcade-health-shell">
        <UiAtlasSprite region={`hud-${player}`} />
        <div className="health-frame">
          <div className="health-trail" style={{ width: `${health}%` }} />
          <div className="health-fill" style={{ width: `${health}%` }} />
          <div className="health-chip" style={{ width: `${100 - health}%` }} />
          <div className="health-frame__shine" />
          <div className="health-frame__ticks" />
        </div>
      </div>
      <div className="fighter-hud__meta">
        <span>{health.toString().padStart(3, '0')}</span>
        <span className="round-pips" aria-label={`${wins} rounds won`}>
          {Array.from({ length: ROUNDS_TO_WIN }, (_, index) => (
            <em className={index < wins ? 'round-pip round-pip--won' : 'round-pip'} key={index} />
          ))}
        </span>
        <i>{status}</i>
      </div>
      <div className="meter-frame">
        <div className="meter-fill" style={{ width: `${meter}%` }} />
        <b>{specialMove}</b>
      </div>
      <div className={`fighter-sprite-status fighter-sprite-status--${spriteDiagnostic.status}`}>
        SPRITE {spriteDiagnostic.status === 'error' ? `FALLBACK // ${spriteDiagnostic.animation}` : spriteDiagnostic.status.toUpperCase()}
      </div>
    </div>
  )
}

const ComboCounter = ({ player }: { player: PlayerId }) => {
  const count = useGameStore((state) => (state.fighters[player].comboTimer > 0 ? state.fighters[player].comboShown : 0))
  if (count < 2) return null
  return (
    <div className={`combo-counter combo-counter--${player}`} key={count}>
      <b>{count}</b>
      <span>HITS</span>
    </div>
  )
}

const RoundResultBanner = () => {
  const show = useGameStore((state) => state.phase === 'ko' && state.matchWinner === null)
  const winner = useGameStore((state) => state.winner)
  const winnerName = useGameStore((state) => (state.winner ? state.fighters[state.winner].name : null))
  const timeOut = useGameStore((state) => state.fighters.p1.health > 0 && state.fighters.p2.health > 0)
  const perfect = useGameStore((state) => state.perfect)
  if (!show) return null
  return (
    <div className="round-result">
      <span className="round-result__word">{timeOut ? 'TIME' : winner ? 'K.O.' : 'DOUBLE K.O.'}</span>
      {perfect && <strong className="perfect-word">PERFECT</strong>}
      <span className="round-result__winner">{winnerName ? `${winnerName} WINS THE ROUND` : 'DRAW ROUND'}</span>
    </div>
  )
}

const ControlColumn = ({
  side,
  rows,
}: {
  side: string
  rows: [string, string][]
}) => (
  <div className="control-column">
    <h4>{side}</h4>
    {rows.map(([key, move]) => (
      <p key={key}>
        <kbd>{key}</kbd>
        <span>{move}</span>
      </p>
    ))}
  </div>
)

const StageSelect = () => {
  const selectedStageId = useGameStore((state) => state.selectedStageId)
  const setSelectedStageId = useGameStore((state) => state.setSelectedStageId)

  return (
    <section className="stage-select">
      <div>
        <span className="eyebrow">STAGE SELECT</span>
        <h3>Choose the battleground.</h3>
      </div>
      <div className="stage-select__grid">
        {STAGE_OPTIONS.map((stage) => (
          <button
            className={`stage-choice ${selectedStageId === stage.id ? 'stage-choice--active' : ''}`}
            key={stage.id}
            type="button"
            onClick={() => setSelectedStageId(stage.id)}
          >
            {stage.previewThumbnail ? (
              <img src={stage.previewThumbnail} alt="" />
            ) : (
              <span className="stage-choice__fallback">3D</span>
            )}
            <strong>{stage.name}</strong>
            <small>{stage.artEnabled ? 'LAYERED ART' : 'PROCEDURAL FALLBACK'}</small>
          </button>
        ))}
      </div>
    </section>
  )
}

const FighterVisualDebug = ({ id }: { id: PlayerId }) => {
  const fighter = useGameStore((state) => state.fighters[id])
  const spriteDiagnostic = useGameStore((state) => state.spriteDiagnostics[id])
  const animationName = (spriteDiagnostic.animation || getSpriteAnimation(fighter)) as SpriteAnimationName
  const animation = getSpriteAnimationConfig(SPRITE_FIGHTERS[fighter.spriteFighterId], animationName)

  return (
    <div>
      <b>{id.toUpperCase()}</b>
      <span>{getFighterVisualState(fighter)}</span>
      <span>{animationName} // FRAME {spriteDiagnostic.frameIndex + 1}/{spriteDiagnostic.frameCount} // {spriteDiagnostic.fps || animation.fps} FPS</span>
      <span>V {fighter.vx.toFixed(2)}, {fighter.vy.toFixed(2)} // FACE {fighter.facing === 1 ? 'RIGHT' : 'LEFT'} // {fighter.grounded ? 'GROUNDED' : 'AIRBORNE'}</span>
      <span>{fighter.attack ? `ATTACK ${fighter.attack.type.toUpperCase()}` : 'ATTACK OFF'} // {fighter.blocking ? 'BLOCK ON' : 'BLOCK OFF'} // {fighter.hitStun > 0 ? 'HIT ON' : 'HIT OFF'} // {fighter.ko ? 'KO ON' : 'KO OFF'}</span>
      {spriteDiagnostic.status === 'error' && <em>FALLBACK // missing {spriteDiagnostic.animation}.png</em>}
    </div>
  )
}

const FighterDebugOverlay = () => {
  const phase = useGameStore((state) => state.phase)
  const debugSprites = useGameStore((state) => state.debugSprites)
  const p2ControlMode = useGameStore((state) => state.p2ControlMode)
  const p2ControlLabel = P2_CONTROL_OPTIONS.find((option) => option.mode === p2ControlMode)?.label ?? p2ControlMode
  const spriteAnimationPaused = useGameStore((state) => state.spriteAnimationPaused)
  const spriteAnimationPreview = useGameStore((state) => state.spriteAnimationPreview)
  const debugSpriteBounds = useGameStore((state) => state.debugSpriteBounds)
  const debugSpriteOrigin = useGameStore((state) => state.debugSpriteOrigin)
  const toggleSpriteAnimationPause = useGameStore((state) => state.toggleSpriteAnimationPause)
  const stepSpriteAnimation = useGameStore((state) => state.stepSpriteAnimation)
  const setSpriteAnimationPreview = useGameStore((state) => state.setSpriteAnimationPreview)
  const toggleSpriteBounds = useGameStore((state) => state.toggleSpriteBounds)
  const toggleSpriteOrigin = useGameStore((state) => state.toggleSpriteOrigin)
  if (!debugSprites || (phase !== 'fight' && phase !== 'paused')) return null

  return (
    <aside className="fighter-visual-debug">
      <strong>SPRITE RENDERER // P2 {p2ControlLabel}</strong>
      <FighterVisualDebug id="p1" />
      <FighterVisualDebug id="p2" />
      <div className="fighter-visual-debug__controls">
        <label>
          PREVIEW
          <select
            value={spriteAnimationPreview ?? ''}
            onChange={(event) => setSpriteAnimationPreview((event.target.value || null) as SpriteAnimationName | null)}
          >
            <option value="">LIVE MATCH</option>
            {SPRITE_ANIMATION_NAMES.map((animation) => (
              <option key={animation} value={animation}>{animation}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={toggleSpriteAnimationPause}>
          {spriteAnimationPaused ? 'PLAY' : 'PAUSE'}
        </button>
        <button type="button" onClick={stepSpriteAnimation}>STEP +1</button>
        <button type="button" onClick={toggleSpriteBounds}>BOUNDS {debugSpriteBounds ? 'ON' : 'OFF'}</button>
        <button type="button" onClick={toggleSpriteOrigin}>ORIGIN {debugSpriteOrigin ? 'ON' : 'OFF'}</button>
      </div>
    </aside>
  )
}

const TitleScreen = () => {
  const startMatch = useGameStore((state) => state.startMatch)
  const p2ControlMode = useGameStore((state) => state.p2ControlMode)
  const p2ControlLabel = P2_CONTROL_OPTIONS.find((option) => option.mode === p2ControlMode)?.label ?? p2ControlMode
  return (
    <div className="overlay overlay--title">
      <div className="title-card">
        <span className="eyebrow">APE DISTRICT // NIGHT MARKET</span>
        <h1>
          APE
          <strong>FIGHTER</strong>
        </h1>
        <p className="title-card__tagline">SPRITE FIGHTERS. HEAVY HITS. ONE ROUND.</p>
        <p className="title-card__space">PRESS SPACE TO START</p>
      </div>
      <div className="setup-dock">
        <CharacterSelect />
        <StageSelect />
        <div className="controls-panel">
          <div>
            <span className="eyebrow">KEYBOARD MATCHUP</span>
            <h3>Two players. One keyboard.</h3>
          </div>
          <div className="controls-grid">
            <ControlColumn
              side="PLAYER 1"
              rows={[
                ['A / D', 'WALK'],
                ['W / S', 'JUMP / BLOCK'],
                ['Q', 'DASH'],
                ['F G H R', 'PUNCH / HEAVY / KICK / SPECIAL'],
              ]}
            />
            <ControlColumn
              side={`PLAYER 2 // ${p2ControlLabel}`}
              rows={[
                ['← / →', 'WALK'],
                ['↑ / ↓', 'JUMP / BLOCK'],
                ['/', 'DASH'],
                ['J K L I', 'PUNCH / HEAVY / KICK / SPECIAL'],
              ]}
            />
          </div>
        </div>
        <button className="primary-button setup-dock__start" onClick={startMatch}>
          START BATTLE
        </button>
      </div>
    </div>
  )
}

const KoScreen = () => {
  const winner = useGameStore((state) => (state.matchWinner === 'draw' ? null : state.matchWinner))
  const winnerName = useGameStore((state) => (winner ? state.fighters[winner].name : 'DRAW'))
  const rematch = useGameStore((state) => state.rematch)
  const perfect = useGameStore((state) => state.perfect)
  const returnToTitle = useGameStore((state) => state.returnToTitle)

  return (
    <div className="overlay overlay--ko">
      <div className="ko-card">
        <UiAtlasSprite region="panel" />
        <UiAtlasSprite region="ko" />
        <span className="ko-word">{winner ? 'K.O.' : 'DRAW'}</span>
        {perfect && <strong className="perfect-word">PERFECT</strong>}
        <span className="eyebrow">{winner ? 'WINNER' : 'EVEN MATCH'}</span>
        <h2>{winnerName}</h2>
        {winner && <UiAtlasSprite region={winner === 'p1' ? 'win-p1' : 'win-p2'} />}
        <p className={`victory-word ${winner ? 'victory-word--win' : ''}`}>{winner ? 'WIN' : 'DRAW'}</p>
        <div className="overlay-actions">
          <button className="primary-button" onClick={rematch}>
            RUN IT BACK
          </button>
          <button className="secondary-button" onClick={returnToTitle}>
            CHARACTER SELECT
          </button>
        </div>
      </div>
    </div>
  )
}

const PauseScreen = () => {
  const togglePause = useGameStore((state) => state.togglePause)
  const restartMatch = useGameStore((state) => state.restartMatch)
  const returnToTitle = useGameStore((state) => state.returnToTitle)

  return (
    <div className="overlay overlay--pause">
      <div className="pause-card">
        <UiAtlasSprite region="panel" />
        <span className="eyebrow">MATCH PAUSED</span>
        <h2>PAUSE</h2>
        <p>Take a breath. Press <kbd>ESC</kbd> when both players are ready.</p>
        <div className="pause-card__rule" />
        <div className="overlay-actions">
          <button className="primary-button" onClick={togglePause}>RESUME</button>
          <button className="secondary-button" onClick={restartMatch}>RESTART ROUND</button>
          <button className="secondary-button" onClick={returnToTitle}>CHARACTER SELECT</button>
        </div>
      </div>
    </div>
  )
}

export const GameUI = () => {
  const phase = useGameStore((state) => state.phase)
  const timer = useGameStore((state) => Math.ceil(state.timer))
  const impactFlash = useGameStore((state) => state.shake > 0.25)
  const superFlash = useGameStore((state) =>
    (['p1', 'p2'] as const).some(
      (id) => state.fighters[id].attack?.type === 'special' && state.fighters[id].attack!.elapsed < 0.3,
    ),
  )
  const debugHitboxes = useGameStore((state) => state.debugHitboxes)
  const debugSprites = useGameStore((state) => state.debugSprites)
  const round = useGameStore((state) => state.round)
  const roundCallout = useGameStore((state) => {
    if (state.phase !== 'fight' || state.roundIntro <= 0) return null
    if (state.roundIntro <= 0.82) return 'FIGHT!'
    const finalRound =
      state.roundWins.p1 === ROUNDS_TO_WIN - 1 && state.roundWins.p2 === ROUNDS_TO_WIN - 1
    return finalRound ? 'FINAL ROUND' : `ROUND ${state.round}`
  })
  const showMatchResult = useGameStore((state) => state.phase === 'ko' && state.matchWinner !== null)
  const soundEnabled = useGameStore((state) => state.soundEnabled)
  const toggleSound = useGameStore((state) => state.toggleSound)
  const togglePause = useGameStore((state) => state.togglePause)

  return (
    <>
      <AudioController />
      <header className="hud">
        <HealthBar player="p1" />
        <div className="round-clock">
          <span>ROUND {round.toString().padStart(2, '0')}</span>
          <b>{timer.toString().padStart(2, '0')}</b>
        </div>
        <HealthBar player="p2" />
      </header>
      <div className={`impact-flash ${impactFlash ? 'impact-flash--active' : ''}`} />
      <div className={`super-flash ${superFlash ? 'super-flash--active' : ''}`} />
      <div className="debug-note">
        <kbd>B</kbd> HITBOXES {debugHitboxes ? 'ON' : 'OFF'} // <kbd>V</kbd> SPRITE DEBUG {debugSprites ? 'ON' : 'OFF'}
      </div>
      <FighterDebugOverlay />
      <button className="sound-toggle" type="button" onClick={toggleSound}>
        SOUND {soundEnabled ? 'ON' : 'OFF'}
      </button>
      {phase === 'fight' && (
        <button className="pause-toggle" type="button" onClick={togglePause}>
          PAUSE <kbd>ESC</kbd>
        </button>
      )}
      <ComboCounter player="p1" />
      <ComboCounter player="p2" />
      <RoundResultBanner />
      {roundCallout && (
        <div className={`round-callout round-callout--${roundCallout === 'FIGHT!' ? 'fight' : 'round'}`} key={roundCallout}>
          <UiAtlasSprite region={roundCallout === 'FIGHT!' ? 'fight' : 'round'} />
          <span>{roundCallout}</span>
        </div>
      )}
      {phase === 'title' && <TitleScreen />}
      {showMatchResult && <KoScreen />}
      {phase === 'paused' && <PauseScreen />}
    </>
  )
}
