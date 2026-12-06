
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Pause, Play, RotateCcw, ShoppingBasket, Clock3, Coins,
  Users, Volume2, VolumeX, Trash2, Star, Zap, Gift
} from 'lucide-react'
import './App.css'

const PRODUCTS = [
  { id: 'kimbap', name: '삼각김밥', emoji: '🍙', price: 1500, cost: 900, color: 'mint' },
  { id: 'ramen', name: '컵라면', emoji: '🍜', price: 2000, cost: 1200, color: 'peach' },
  { id: 'drink', name: '음료수', emoji: '🥤', price: 1500, cost: 800, color: 'blue' },
  { id: 'snack', name: '과자', emoji: '🍪', price: 2000, cost: 1000, color: 'yellow' },
  { id: 'lunch', name: '도시락', emoji: '🍱', price: 4500, cost: 3000, color: 'pink' },
]

const INITIAL_STOCK = {
  kimbap: 5, ramen: 5, drink: 5, snack: 5, lunch: 4,
}

const GAME_SECONDS = 90
const TARGET_SALES = 30000
const STORAGE_KEY = 'yummy-store-data'

const DIFFICULTIES = {
  easy: { label: '쉬움', interval: 7, patience: 18 },
  normal: { label: '보통', interval: 5, patience: 18 },
  hard: { label: '어려움', interval: 4, patience: 18 },
}

const CUSTOMER_TYPES = [
  { type: 'regular', label: '느긋한 손님', patience: 22, bonus: 0, emoji: '🐻' },
  { type: 'hurry', label: '급한 손님', patience: 12, bonus: 500, emoji: '🐰' },
  { type: 'fan', label: '단골 손님', patience: 18, bonus: 300, emoji: '🐱' },
]

const CUSTOMER_NAMES = ['몽실이', '두부', '콩이', '보리', '초코', '별이', '감자']

const MISSIONS = [
  { id: 'serve', title: '친절한 사장님', description: '손님 5명 응대하기', target: 5 },
  { id: 'kimbap', title: '삼각김밥 마스터', description: '삼각김밥 3개 판매하기', target: 3 },
  { id: 'combo', title: '콤보 달인', description: '3연속 판매 성공하기', target: 3 },
]

function money(value) {
  return `${Math.max(0, value).toLocaleString('ko-KR')}원`
}

function readSavedData() {
  const defaults = { bestSales: 0, soundOn: false }

  try {
    const raw = localStorage.getItem(STORAGE_KEY)

    if (!raw) {
      const oldBest = Number(localStorage.getItem('yummy-best-sales') || 0)
      return {
        ...defaults,
        bestSales: Number.isFinite(oldBest) && oldBest >= 0 ? oldBest : 0,
      }
    }

    const data = JSON.parse(raw)

    if (
      !data ||
      data.version !== 1 ||
      !Number.isFinite(data.bestSales) ||
      data.bestSales < 0 ||
      typeof data.soundOn !== 'boolean'
    ) {
      throw new Error('저장 데이터 형식 오류')
    }

    return { bestSales: data.bestSales, soundOn: data.soundOn }
  } catch (error) {
    console.warn('저장 데이터를 기본값으로 복구합니다.', error)
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem('yummy-best-sales')
    } catch { }
    return defaults
  }
}

function makeCustomer(difficulty) {
  const product = PRODUCTS[Math.floor(Math.random() * PRODUCTS.length)]
  const name = CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)]
  const type = CUSTOMER_TYPES[Math.floor(Math.random() * CUSTOMER_TYPES.length)]

  return {
    id: `${Date.now()}-${Math.random()}`,
    name,
    productId: product.id,
    type: type.type,
    typeLabel: type.label,
    emoji: type.emoji,
    patience: Math.min(type.patience, DIFFICULTIES[difficulty].patience + 4),
    bonus: type.bonus,
  }
}

function App() {
  const [phase, setPhase] = useState('ready')
  const [difficulty, setDifficulty] = useState('normal')
  const [timeLeft, setTimeLeft] = useState(GAME_SECONDS)
  const [sales, setSales] = useState(0)
  const [cash, setCash] = useState(10000)
  const [stock, setStock] = useState({ ...INITIAL_STOCK })
  const [customer, setCustomer] = useState(null)
  const [served, setServed] = useState(0)
  const [missed, setMissed] = useState(0)
  const [notice, setNotice] = useState('어서 오세요! 오늘도 냠냠 편의점입니다 🍀')

  const [savedData, setSavedData] = useState(readSavedData)
  const soundOn = savedData.soundOn
  const bestSales = savedData.bestSales

  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [productSales, setProductSales] = useState({})
  const [missionDone, setMissionDone] = useState([])
  const [missionReward, setMissionReward] = useState(0)

  const [spawnWait, setSpawnWait] = useState(0)
  const [rushActive, setRushActive] = useState(false)
  const [rushTimer, setRushTimer] = useState(0)
  const [rushCountdown, setRushCountdown] = useState(22)

  const [lastEvent, setLastEvent] = useState('')
  const [showResetConfirm, setShowResetConfirm] = useState(false)

  const currentProduct = useMemo(
    () => customer
      ? PRODUCTS.find((product) => product.id === customer.productId)
      : null,
    [customer]
  )

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 1,
          bestSales,
          soundOn,
        })
      )
    } catch (error) {
      console.warn('저장에 실패했습니다.', error)
    }
  }, [bestSales, soundOn])

  const playEffect = useCallback((type) => {
    if (!soundOn) return

    let context

    try {
      const AudioClass = window.AudioContext || window.webkitAudioContext
      if (!AudioClass) return

      context = new AudioClass()

      const settings = {
        success: [660, 880],
        wrong: [220, 165],
        restock: [523, 659, 784],
        bonus: [784, 988, 1175],
      }

      const notes = settings[type] || settings.success

      const play = () => {
        notes.forEach((frequency, index) => {
          const oscillator = context.createOscillator()
          const gain = context.createGain()
          const start = context.currentTime + index * 0.1

          oscillator.type = 'sine'
          oscillator.frequency.setValueAtTime(frequency, start)

          gain.gain.setValueAtTime(0.0001, start)
          gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02)
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)

          oscillator.connect(gain)
          gain.connect(context.destination)
          oscillator.start(start)
          oscillator.stop(start + 0.2)
        })

        window.setTimeout(() => context.close().catch(() => { }), 900)
      }

      if (context.state === 'suspended') {
        context.resume().then(play).catch(() => context.close())
      } else {
        play()
      }
    } catch {
      if (context) context.close().catch(() => { })
    }
  }, [soundOn])

  const resetGame = useCallback(() => {
    setPhase('ready')
    setTimeLeft(GAME_SECONDS)
    setSales(0)
    setCash(10000)
    setStock({ ...INITIAL_STOCK })
    setCustomer(null)
    setServed(0)
    setMissed(0)
    setCombo(0)
    setMaxCombo(0)
    setProductSales({})
    setMissionDone([])
    setMissionReward(0)
    setSpawnWait(0)
    setRushActive(false)
    setRushTimer(0)
    setRushCountdown(22)
    setLastEvent('')
    setNotice('준비됐나요? 영업 시작 버튼을 눌러주세요! 🌷')
  }, [])

  const startGame = () => {
    setPhase('playing')
    setTimeLeft(GAME_SECONDS)
    setSales(0)
    setCash(10000)
    setStock({ ...INITIAL_STOCK })
    setCustomer(makeCustomer(difficulty))
    setServed(0)
    setMissed(0)
    setCombo(0)
    setMaxCombo(0)
    setProductSales({})
    setMissionDone([])
    setMissionReward(0)
    setSpawnWait(0)
    setRushActive(false)
    setRushTimer(0)
    setRushCountdown(22)
    setLastEvent('')
    setNotice('영업 시작! 손님 주문을 확인해 주세요.')
  }

  // 게임 타이머, 손님 대기, 손님 등장, 러시아워
  useEffect(() => {
    if (phase !== 'playing') return undefined

    const timer = window.setInterval(() => {
      setTimeLeft((value) => Math.max(0, value - 1))

      setCustomer((current) => {
        if (!current) return null

        const patience = current.patience - 1

        if (patience <= 0) {
          setMissed((value) => value + 1)
          setCombo(0)
          setSpawnWait(DIFFICULTIES[difficulty].interval)
          setNotice(`${current.name} 손님이 기다리다 돌아갔어요. 다음 손님을 기다려 주세요.`)
          return null
        }

        return { ...current, patience }
      })

      setSpawnWait((wait) => {
        if (customer || wait <= 0) return wait
        return Math.max(0, wait - 1)
      })

      setRushCountdown((value) => {
        if (rushActive) return value
        if (value <= 1) {
          setRushActive(true)
          setRushTimer(8)
          setLastEvent('🚨 러시아워 시작! 판매 보너스가 적용돼요!')
          setNotice('🚨 손님이 몰려오고 있어요! 지금 판매하면 보너스!')
          return 22
        }
        return value - 1
      })

      if (rushActive) {
        setRushTimer((value) => {
          if (value <= 1) {
            setRushActive(false)
            setLastEvent('러시아워가 끝났어요. 다시 차분하게 영업해요.')
            return 0
          }
          return value - 1
        })
      }
    }, 1000)

    return () => window.clearInterval(timer)
  }, [phase, difficulty, customer, rushActive])

  // 빈 손님 자리에 새 손님 등장
  useEffect(() => {
    if (phase !== 'playing' || customer || spawnWait > 0) return

    const timeout = window.setTimeout(() => {
      setCustomer(makeCustomer(difficulty))
    }, 350)

    return () => window.clearTimeout(timeout)
  }, [phase, customer, spawnWait, difficulty])

  // 영업 종료
  useEffect(() => {
    if (phase !== 'playing' || timeLeft !== 0) return

    setPhase('finished')
    setCustomer(null)

    setNotice(
      sales >= TARGET_SALES
        ? '축하해요! 오늘의 매출 목표를 달성했어요! 🎉'
        : '오늘 영업이 끝났어요. 다음 영업에 다시 도전해 봐요!'
    )

    setSavedData((previous) => ({
      ...previous,
      bestSales: Math.max(previous.bestSales, sales),
    }))
  }, [phase, timeLeft, sales])

  const completeMission = (id, reward, message) => {
    if (missionDone.includes(id)) return

    setMissionDone((previous) => [...previous, id])
    setMissionReward((previous) => previous + reward)
    setCash((previous) => previous + reward)
    setNotice(`${message} 보상 ${money(reward)} 획득! 🎁`)
    playEffect('bonus')
  }

  const sellProduct = (product) => {
    if (phase !== 'playing' || !customer) return

    if (customer.productId !== product.id) {
      setNotice(`${customer.name} 손님은 ${currentProduct?.name}을(를) 찾고 있어요.`)
      setCombo(0)
      playEffect('wrong')
      return
    }

    if (stock[product.id] <= 0) {
      setNotice(`${product.name} 재고가 없어요. 재고를 보충해 주세요.`)
      return
    }

    const nextCombo = combo + 1
    const comboBonus = nextCombo >= 3 ? 500 : 0
    const rushBonus = rushActive ? 500 : 0
    const customerBonus = customer.bonus
    const totalBonus = comboBonus + rushBonus + customerBonus
    const earned = product.price + totalBonus

    setStock((previous) => ({
      ...previous,
      [product.id]: previous[product.id] - 1,
    }))

    setSales((previous) => previous + earned)
    setCash((previous) => previous + earned)
    setServed((previous) => previous + 1)
    setCombo(nextCombo)
    setMaxCombo((previous) => Math.max(previous, nextCombo))

    setProductSales((previous) => ({
      ...previous,
      [product.id]: (previous[product.id] || 0) + 1,
    }))

    const bonusText = totalBonus > 0
      ? ` 보너스 +${money(totalBonus)}!`
      : ''

    setNotice(`${customer.name} 손님에게 ${product.name} 판매 완료! +${money(earned)} 💛${bonusText}`)
    setLastEvent(nextCombo >= 3 ? `🔥 ${nextCombo} COMBO!` : '')

    playEffect(totalBonus > 0 ? 'bonus' : 'success')

    // 다음 손님 등장까지 난이도별 대기
    setCustomer(null)
    setSpawnWait(rushActive ? 1 : DIFFICULTIES[difficulty].interval)

    if (nextCombo >= 3 && nextCombo % 3 === 0) {
      setNotice((previous) => `${previous} ${nextCombo}콤보 보너스!`)
    }
  }

  const restock = (product) => {
    if (phase !== 'playing') return

    const quantity = 3
    const total = product.cost * quantity

    if (cash < total) {
      setNotice(`${product.name} ${quantity}개를 살 돈이 부족해요.`)
      return
    }

    setCash((previous) => previous - total)
    setStock((previous) => ({
      ...previous,
      [product.id]: previous[product.id] + quantity,
    }))

    setNotice(`${product.name} ${quantity}개를 보충했어요. -${money(total)}`)
    playEffect('restock')
  }

  const togglePause = () => {
    if (phase === 'playing') {
      setPhase('paused')
      setNotice('잠시 쉬어가요. 준비되면 영업 재개를 눌러주세요.')
    } else if (phase === 'paused') {
      setPhase('playing')
      setNotice('영업을 다시 시작합니다!')
    }
  }

  const toggleSound = () => {
    setSavedData((previous) => ({
      ...previous,
      soundOn: !previous.soundOn,
    }))
  }

  const resetSavedData = () => {
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem('yummy-best-sales')
    } catch (error) {
      console.warn('저장 데이터 초기화 실패', error)
    }

    setSavedData({ bestSales: 0, soundOn: false })
    setShowResetConfirm(false)
    setNotice('저장 기록을 초기화했어요. 새로운 기록에 도전해 봐요! 🌱')
  }

  const serveMissionProgress = Math.min(served, 5)
  const kimbapProgress = Math.min(productSales.kimbap || 0, 3)
  const comboProgress = Math.min(maxCombo, 3)

  const missions = [
    {
      id: 'serve',
      title: '친절한 사장님',
      description: '손님 5명 응대하기',
      progress: serveMissionProgress,
      target: 5,
      reward: 1500,
    },
    {
      id: 'kimbap',
      title: '삼각김밥 마스터',
      description: '삼각김밥 3개 판매하기',
      progress: kimbapProgress,
      target: 3,
      reward: 1000,
    },
    {
      id: 'combo',
      title: '콤보 달인',
      description: '3연속 판매 성공하기',
      progress: comboProgress,
      target: 3,
      reward: 2000,
    },
  ]

  useEffect(() => {
    if (phase !== 'playing') return

    missions.forEach((mission) => {
      if (
        mission.progress >= mission.target &&
        !missionDone.includes(mission.id)
      ) {
        completeMission(
          mission.id,
          mission.reward,
          `미션 완료! ${mission.title}`
        )
      }
    })
  }, [served, productSales, maxCombo, phase])

  const success = sales >= TARGET_SALES
  const progress = Math.min(100, (sales / TARGET_SALES) * 100)

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">🏪</div>
          <div>
            <p className="eyebrow">TINY STORE SIMULATOR</p>
            <h1>오늘도 냠냠 편의점</h1>
          </div>
        </div>

        <button
          className="sound-button"
          onClick={toggleSound}
          aria-pressed={soundOn}
        >
          {soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
          <span>효과음 {soundOn ? '켜짐' : '꺼짐'}</span>
        </button>
      </header>

      <section className="dashboard" aria-label="게임 현황">
        <div className="stat-card time-stat">
          <span className="stat-icon"><Clock3 size={19} /></span>
          <div><small>남은 시간</small><strong>00:{String(timeLeft).padStart(2, '0')}</strong></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon"><Coins size={19} /></span>
          <div><small>오늘 매출</small><strong>{money(sales)}</strong></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon"><ShoppingBasket size={19} /></span>
          <div><small>보유 금액</small><strong>{money(cash)}</strong></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon"><Users size={19} /></span>
          <div><small>응대한 손님</small><strong>{served}명</strong></div>
        </div>
      </section>

      <section className="goal-row">
        <div className="goal-copy">
          <span>오늘의 매출 목표</span>
          <strong>{money(TARGET_SALES)}</strong>
        </div>
        <div className="goal-track">
          <div className="goal-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className="goal-percent">{Math.round(progress)}%</span>
      </section>

      <section className="game-layout">
        <div className="store-panel">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">MY LITTLE STORE</span>
              <h2>우리 동네 냠냠점</h2>
            </div>
            <span className={`open-badge ${phase === 'playing' ? 'is-open' : ''}`}>
              {phase === 'playing' ? '영업 중' : phase === 'paused' ? '잠시 휴식' : '영업 준비'}
            </span>
          </div>

          <div className="store-scene">
            <div className="window-display">
              <span>☀️ 오늘도 좋은 하루!</span><span className="window-cloud">☁️</span>
            </div>
            <div className="shelf shelf-left">
              <span className="shelf-label">간식 코너</span>
              <div className="shelf-items"><span>🍪</span><span>🍫</span><span>🍬</span></div>
            </div>
            <div className="shelf shelf-right">
              <span className="shelf-label">라면 코너</span>
              <div className="shelf-items"><span>🍜</span><span>🍲</span><span>🥡</span></div>
            </div>
            <div className="fridge">
              <span className="fridge-label">시원한 음료</span>
              <div>🥤 🧃 🧋</div><div>🥛 🧊 🍹</div>
            </div>
            <div className="center-mat"><span>WELCOME</span><b>🌼</b></div>
            <div className="checkout-counter">
              <span>💳</span><div><b>냠냠 계산대</b><small>어서 오세요!</small></div>
            </div>

            {customer && phase === 'playing' && (
              <div className="customer-avatar">
                <span>{customer.emoji}</span>
                <small>{customer.name}</small>
                <em>{customer.typeLabel}</em>
              </div>
            )}

            {rushActive && phase === 'playing' && (
              <div className="rush-banner">🚨 러시아워! 보너스 판매 중!</div>
            )}

            {lastEvent && phase === 'playing' && (
              <div className="event-float">{lastEvent}</div>
            )}

            {phase !== 'playing' && (
              <div className="scene-overlay">
                <div className="overlay-card">
                  <span className="overlay-emoji">
                    {phase === 'finished' ? (success ? '🎉' : '🌙') : phase === 'paused' ? '☕' : '🌷'}
                  </span>
                  <h3>
                    {phase === 'finished'
                      ? success ? '오늘도 대성공!' : '오늘 영업 끝!'
                      : phase === 'paused' ? '잠깐 쉬어가기' : '오늘의 영업을 시작해 볼까요?'}
                  </h3>
                  <p>
                    {phase === 'finished'
                      ? `최종 매출 ${money(sales)} · 손님 ${served}명 응대`
                      : phase === 'paused'
                        ? '준비되면 다시 영업을 시작해요.'
                        : '손님의 주문을 확인하고 상품을 클릭해 판매해 보세요.'}
                  </p>

                  {phase === 'ready' && (
                    <div className="difficulty-picker">
                      <span>게임 난이도</span>
                      <div>
                        {Object.entries(DIFFICULTIES).map(([key, item]) => (
                          <button
                            key={key}
                            className={`tiny-choice ${difficulty === key ? 'selected' : ''}`}
                            onClick={() => setDifficulty(key)}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {phase === 'ready' && (
                    <button className="primary-button" onClick={startGame}>
                      <Play size={16} fill="currentColor" /> 영업 시작
                    </button>
                  )}
                  {phase === 'paused' && (
                    <button className="primary-button" onClick={togglePause}>
                      <Play size={16} fill="currentColor" /> 영업 재개
                    </button>
                  )}
                  {phase === 'finished' && (
                    <button className="primary-button" onClick={resetGame}>
                      <RotateCcw size={16} /> 다시 도전하기
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="store-footer">
            <div><span className="mini-dot" />{phase === 'playing' ? '손님을 응대하고 있어요' : '사장님을 기다리고 있어요'}</div>
            <div className="footer-actions">
              {phase === 'playing' && (
                <button className="icon-button" onClick={togglePause}><Pause size={14} /> 일시정지</button>
              )}
              {phase === 'paused' && (
                <button className="icon-button" onClick={togglePause}><Play size={14} /> 재개</button>
              )}
              <button className="icon-button subtle" onClick={resetGame}><RotateCcw size={14} /> 초기화</button>
            </div>
          </div>
        </div>

        <aside className="order-panel">
          <div className="order-heading">
            <div><span className="section-kicker">CUSTOMER ORDER</span><h2>손님 주문</h2></div>
            <span className="order-bubble">💬</span>
          </div>

          {customer && phase === 'playing' ? (
            <div className="order-card">
              <div className="customer-face">{customer.emoji}</div>
              <p className="customer-name">{customer.name} 손님</p>
              <span className="customer-type-pill">{customer.typeLabel}</span>
              <p className="order-quote">“{customer.type === 'hurry' ? '빨리 부탁드려요!' : customer.type === 'fan' ? '사장님, 오늘도 왔어요!' : '이거 하나 주세요!'}”</p>
              <div className="wanted-product">
                <span>{currentProduct?.emoji}</span>
                <div><small>찾으시는 상품</small><strong>{currentProduct?.name}</strong></div>
                <b>{money(currentProduct?.price || 0)}</b>
              </div>
              {customer.bonus > 0 && (
                <div className="customer-bonus">✨ 판매 보너스 +{money(customer.bonus)}</div>
              )}
              <div className="patience-row"><span>기다리는 시간</span><strong>{customer.patience}초</strong></div>
              <div className="patience-track">
                <div style={{ width: `${(customer.patience / 22) * 100}%` }} />
              </div>
            </div>
          ) : (
            <div className="empty-order">
              <span>{phase === 'finished' ? '🧾' : '💤'}</span>
              <strong>{phase === 'finished' ? '영업이 종료됐어요' : '다음 손님을 기다리는 중'}</strong>
              <small>{phase === 'playing' ? `${spawnWait}초 후 손님이 도착해요.` : '영업을 시작하면 손님이 찾아와요.'}</small>
            </div>
          )}

          <div className="notice-box" role="status" aria-live="polite">{notice}</div>

          <div className="combo-card">
            <div><Zap size={16} /><span>연속 판매 콤보</span></div>
            <strong>{combo} <small>COMBO</small></strong>
            <span className="combo-help">3콤보마다 추가 보너스!</span>
          </div>

          <div className="best-score">
            <span>🏆 나의 최고 매출</span><strong>{money(bestSales)}</strong>
          </div>

          <div className="reset-data-area">
            {!showResetConfirm ? (
              <button
                className="reset-data-button"
                onClick={() => setShowResetConfirm(true)}
              >
                <Trash2 size={13} /> 저장 기록 초기화
              </button>
            ) : (
              <div className="reset-confirm">
                <span>최고 매출과 효과음 설정을 초기화할까요?</span>
                <div>
                  <button className="tiny-choice" onClick={() => setShowResetConfirm(false)}>취소</button>
                  <button className="tiny-choice danger" onClick={resetSavedData}>초기화</button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </section>

      <section className="mission-section">
        <div className="mission-heading">
          <div><span className="section-kicker">TODAY'S MISSION</span><h2>오늘의 미션</h2></div>
          <span className="mission-reward"><Gift size={14} /> 보상 {money(missionReward)}</span>
        </div>
        <div className="mission-grid">
          {missions.map((mission) => {
            const done = missionDone.includes(mission.id)
            const percent = Math.min(100, (mission.progress / mission.target) * 100)
            return (
              <article className={`mission-card ${done ? 'completed' : ''}`} key={mission.id}>
                <div className="mission-card-top">
                  <strong>{mission.title}</strong>
                  {done ? <span className="mission-done"><Star size={12} fill="currentColor" /> 완료</span> : <span>🎁 {money(mission.reward)}</span>}
                </div>
                <p>{mission.description}</p>
                <div className="mission-progress"><div style={{ width: `${percent}%` }} /></div>
                <small>{mission.progress}/{mission.target}</small>
              </article>
            )
          })}
        </div>
      </section>

      <section className="products-section">
        <div className="section-title-row">
          <div><span className="section-kicker">PRODUCTS & STOCK</span><h2>상품 진열대</h2></div>
          <p>손님의 주문과 같은 상품을 선택해 주세요.</p>
        </div>
        <div className="product-grid">
          {PRODUCTS.map((product) => (
            <article className={`product-card ${product.color}`} key={product.id}>
              <div className="product-emoji">{product.emoji}</div>
              <div className="product-info">
                <strong>{product.name}</strong>
                <span>{money(product.price)}</span>
                <small>재고 {stock[product.id]}개</small>
              </div>
              <div className="product-actions">
                <button
                  className="sell-button"
                  onClick={() => sellProduct(product)}
                  disabled={phase !== 'playing' || stock[product.id] <= 0}
                >
                  판매
                </button>
                <button
                  className="restock-button"
                  onClick={() => restock(product)}
                  disabled={phase !== 'playing'}
                >
                  +3
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className="game-footer">
        <span>🌱 천천히, 즐겁게! 오늘도 냠냠 편의점</span>
        <span>영업 목표까지 {money(Math.max(0, TARGET_SALES - sales))} 남았어요</span>
      </footer>
    </main>
  )
}

export default App
