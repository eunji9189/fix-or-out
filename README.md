🎮 **지금 플레이하기 → https://fix-or-out.vercel.app/**

# 고칠래? 나갈래? (Fix or Out)

신입 차량 SW 개발자로 입사해 **본부장**까지 올라가는 픽셀 도트 회사생활 타이쿤.
업무 지시를 받아 **개발 PC · 빌드 보드 · 차고지 시험 차량 · 회의실**을 오가며 due date 안에 끝내고,
퇴근 후 고과를 받아 평판을 쌓아 진급 심사를 통과하세요. 못 고치면 나가야 합니다.

> 오마주 원작: 퍼니또 「까끌래 뽀끌래」(2005, 미용실 경영 타이쿤)

![타이틀](docs/screenshots/title.png)

## 스크린샷

| 캐릭터 만들기 | 게임 방법 |
|:---:|:---:|
| ![캐릭터 만들기](docs/screenshots/create.png) | ![게임 방법](docs/screenshots/howto.png) |

| 출근 준비 | 근무 (사무실 · 차고지) |
|:---:|:---:|
| ![출근 준비](docs/screenshots/prep.png) | ![근무](docs/screenshots/office.png) |

| 코딩 | 문서 작업 | 퇴근 정산 |
|:---:|:---:|:---:|
| ![코딩](docs/screenshots/code.png) | ![문서](docs/screenshots/doc.png) | ![정산](docs/screenshots/result.png) |

## 하루의 흐름

1. **출근 준비** — 보드, GPU 크레딧, 커피를 사고 부하직원을 채용합니다.
2. **근무 (09~18시)** — 들어오는 업무를 받아 PC, 빌드 보드, 시험 차량으로 처리합니다.
3. **퇴근 정산** — 점수로 그날의 고과 등급이 정해지고, 평판과 진급 조건이 갱신됩니다.

## 조작법

| 키 | 동작 |
|---|---|
| 방향키 | 이동 (바라보는 쪽이 대상) |
| Space | 바라보는 곳 사용하기 / 확인 |
| Esc | 일시정지 / 퇴근 / 퇴사 |

## 개발

```bash
npm install
npm run dev        # 개발 서버 (http://localhost:5173)
npm run build      # 타입 체크 + 프로덕션 빌드
npm test           # 단위 테스트
```

Phaser 4 + TypeScript + Vite, 클라우드 세이브/명예의 전당은 Supabase를 사용합니다.
