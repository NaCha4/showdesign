# CURVE · 콘서트홀

112 × 141m 규모의 가상 콘서트홀입니다. 2층 객석 2,177석, 1층 스탠딩 2,077자리, 3층 라운지 테이블 84자리로 총 4,338자리를 배치했습니다. 3층에서는 난간에서 공연을 보고, 테이블 뒤편의 매대와 바를 이용할 수 있습니다.

- **기본 공개주소:** https://nacha4.github.io/showdesign/ — 콘서트홀 3D 공연장으로 바로 이동합니다.
- **3D 공연장 직접 접속:** https://nacha4.github.io/showdesign/concert-hall/live/
- **설계도:** https://nacha4.github.io/showdesign/concert-hall/

**Meta Quest**에서는 **VR 입장**을 선택합니다. 왼쪽 스틱으로 걷고 오른쪽 스틱 좌우로 30°씩 회전합니다. 그립 버튼으로 공연 메뉴를 열고 닫을 수 있습니다.

**일반 브라우저**에서는 **화면으로 둘러보기**를 선택합니다. 드래그해 방향을 바꾸고 WASD나 방향키로 이동합니다. 터치 화면에서는 이동 버튼을 사용합니다. M 키로 공연 메뉴를 열고 닫습니다.

## 객석과 공연 연출

- **무대 뒤 스탠딩**은 길이 96.6m, 높이 8.61m의 곡면 중계 스크린을 봅니다. 중앙과 양쪽에 같은 라이브 영상을 띄우고, 그 사이에는 느리게 흐르는 색과 빛을 이어서 전체 화면을 사용합니다. 1층 뒤 시점은 중앙과 측면에서 직접 비교할 수 있습니다.
- **2층 객석**은 무대 주시점에서 26.5m 떨어진 위치부터 26열로 올라갑니다. 시선이 앞 열 관객 눈 위로 120mm 여유를 두고 지나도록 매 열의 높이를 계산했습니다. 첫 열 앞 통로와 난간을 객석보다 낮추고 3층은 별도 상부 화면을 바라보게 했습니다. [FIFA 객석 시야 기하](https://publications.fifa.com/es/football-stadiums-guidelines/general-process-guidelines/design/stadium-bowl/)
- **화면각**은 전체 화면 양끝의 수평 각도와 주시점의 수직 각도로 구분합니다. 도면에는 모델의 스탠딩 자리, 2층 좌석, 3층 난간을 기준으로 측정한 범위가 표시됩니다. 이 수치는 화면의 각 크기를 설명하며 관객이나 장비에 의한 가림까지 보증하지 않습니다. [AVIXA 화면 크기와 관람 거리](https://www.avixa.org/standards/display-image-size-for-2d-content-in-audiovisual-system)
- **공연 연출과 음향**은 무대 전체와 연주자 클로즈업을 교차 편집하고, 앞뒤 스탠딩과 발코니, 라운지에 가상 스피커를 분산 배치합니다. 수용 인원과 음향은 가상 공연장 모델의 값입니다. [Meyer Sound의 구역별 스피커 적용 사례](https://meyersound.com/news/david-geffen-hall/)

## 로컬 실행

이 폴더에서 `python -m http.server 8000 --bind 127.0.0.1`을 실행한 뒤 `http://localhost:8000`을 엽니다. 기본 경로는 공개주소와 동일하게 `concert-hall/live/`로 이동하며 URL의 쿼리와 해시를 유지합니다. VR 모드는 WebXR을 지원하는 환경이며 HTTPS 또는 기기 자신의 localhost 주소에서 열어야 합니다.

## GitHub Pages

게시 소스는 `gh-pages` 브랜치의 루트입니다. 루트 `index.html`이 `concert-hall/live/`로 연결하므로 기본 공개주소에서도 3D 공연장이 열립니다. JavaScript가 꺼져 있을 때는 HTML 자동 이동과 직접 접속 링크를 제공합니다.

정적 파일을 게시하며 별도의 빌드나 서비스 자격 증명 없이 동작합니다. Three.js 0.187.0의 배포 모듈과 MIT 라이선스는 `vendor/three/`에 있습니다.
