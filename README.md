# 모루라이브 Render 통합형 v0.4.1

프론트엔드와 백엔드를 모두 Render Web Service 하나로 배포하는 버전입니다.

## 구조

```text
moru-live-render-v0.4.1/
├── public/
│   ├── index.html
│   ├── watch.html
│   ├── broadcast.html
│   ├── admin.html
│   └── style.css
├── server.js
└── package.json
```

## 로컬 실행

```bash
npm install
npm start
```

접속:

```text
http://localhost:10000
http://localhost:10000/watch
http://localhost:10000/broadcast
http://localhost:10000/admin
```

## Render 배포 설정

Render에서 새 Web Service 생성:

- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Root Directory: 비워두기 또는 이 폴더 루트
- Environment Variables: 없음

배포 후 주소 예시:

```text
https://moru-live.onrender.com
https://moru-live.onrender.com/watch
https://moru-live.onrender.com/broadcast
https://moru-live.onrender.com/admin
```

## 주의

현재 v0.4.1 영상 송출은 테스트용 WebRTC P2P 구조입니다.
소규모 테스트는 가능하지만 1,000명 동시 시청은 다음 단계에서 HLS/LL-HLS 구조로 바꿔야 합니다.

## v0.4.1 수정

- 모바일 방송 시작 시 오류 메시지 표시
- getUserMedia 모바일 호환성 보강
- 카메라 권한/장치 오류 원인 표시
