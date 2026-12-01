# CURVE · 콘서트홀

돔 스크린과 계단식 객석, 3층 파티 라운지를 갖춘 3D 콘서트홀입니다.

- **기본 공개주소:** https://nacha4.github.io/showdesign/ — 콘서트홀 3D 공연장으로 바로 이동합니다.
- **3D 공연장 직접 접속:** https://nacha4.github.io/showdesign/concert-hall/live/
- **설계도:** https://nacha4.github.io/showdesign/concert-hall/

**Meta Quest**에서는 **VR 입장**을 선택합니다. 왼쪽 스틱으로 걷고 오른쪽 스틱 좌우로 30°씩 회전합니다. 그립 버튼으로 공연 메뉴를 열고 닫을 수 있습니다.

**일반 브라우저**에서는 **화면으로 둘러보기**를 선택합니다. 드래그해 방향을 바꾸고 WASD나 방향키로 이동합니다. 터치 화면에서는 이동 버튼을 사용합니다. M 키로 공연 메뉴를 열고 닫습니다.

## 로컬 실행

이 폴더에서 `python -m http.server 8000 --bind 127.0.0.1`을 실행한 뒤 `http://localhost:8000`을 엽니다. 기본 경로는 공개주소와 동일하게 `concert-hall/live/`로 이동하며 URL의 쿼리와 해시를 유지합니다. VR 모드는 WebXR을 지원하는 환경이며 HTTPS 또는 기기 자신의 localhost 주소에서 열어야 합니다.

## GitHub Pages

게시 소스는 `gh-pages` 브랜치의 루트입니다. 루트 `index.html`이 `concert-hall/live/`로 연결하므로 기본 공개주소에서도 3D 공연장이 열립니다. JavaScript가 꺼져 있을 때는 HTML 자동 이동과 직접 접속 링크를 제공합니다.

정적 파일을 게시하며 별도의 빌드나 서비스 자격 증명 없이 동작합니다. Three.js 0.187.0의 배포 모듈과 MIT 라이선스는 `vendor/three/`에 있습니다.
