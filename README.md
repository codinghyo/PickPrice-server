# PickPrice 검색·가격 API

서버 코드 검토용입니다. 먼저 **Node.js 24**가 있는 PC에서 `server`와 `lib`가 보이는 폴더를 엽니다. 별도 패키지나 API 키 없이 아래 명령을 실행할 수 있습니다.

```sh
node --version
node --test server/tests/*.test.mjs
node server/start.mjs --offline
```

마지막 명령은 현재 PC의 127.0.0.1에서만 수신합니다. [오프라인 확인용 주소](http://127.0.0.1:8951/api/prices?trade=retail&q=mouse)를 열면 `rows`가 비어 있고 `blocked`에 공개 판매처가 표시됩니다. 정상적인 시험 응답입니다. 루트 주소 `/`는 404입니다. 웹 화면과 설치 페이지는 포함하지 않습니다. 종료는 Ctrl+C입니다. 포트 충돌 시 실행 전에 `PICKPRICE_PORT` 환경 변수로 빈 포트를 지정하세요.

테스트에서는 판매처 응답을 모의합니다. 테스트 금액은 실제 시세로 사용할 수 없습니다. `--offline`을 **빼면** 실제 조회 시 검색어나 바코드가 해당 외부 서비스로 전송될 수 있습니다. 허용 범위와 호출 비용을 확인한 운영 환경에서만 온라인 조회를 사용하세요. 기존 웹 서버의 운영 설정과 사이트 주소는 공유본에서 제외했습니다.

## 어디를 살펴볼까요?

| 파일 | 역할 |
| --- | --- |
| `server/api.ts` | 웹 표준 Request를 받아 Response로 돌려줍니다. 외부 요청 함수와 설정을 실행 환경에서 받습니다. |
| `server/prices.ts` | `GET /api/prices`에서 일반·도매 검색, 가격·규격·이미지·도서를 조회합니다. |
| `server/offers.ts`, `lib/overseas-lookup.ts` | `GET /api/offers`에서 해외 후보와 참고 환율을 처리합니다. 모바일과 상품 판별 로직을 공유합니다. |
| `lib/us-offers.ts` | `GET /api/us`에서 미국 가격을 조회합니다. 해외 조회와 UPC 요청 한도 및 중복 요청을 관리합니다. |
| `app/api/*/route.ts`, `server/runtime.ts` | 기존 웹앱의 세 진입점과 서버 설정을 연결합니다. Cloudflare의 사이트 로그인과 배포 설정은 별도입니다. |
| `server/node-http.ts`, `server/start.mjs` | 같은 API를 Node 내장 HTTP 서버에 연결합니다. |

## 자체 서버로 옮길 때

1. 현재 Cloudflare와 웹앱의 주소를 유지합니다. 먼저 별도 비공개 환경에서 Node 프로세스 하나로 검증합니다. `createApi`를 요청마다 새로 만들면 요청 병합과 호출 한도가 초기화됩니다. 프로세스 재시작 시 메모리 캐시가 비워지며 여러 인스턴스가 자동으로 공유하지 않습니다.
2. HTTPS와 기존 수준의 인증·접근 제어, 호출 제한을 제공하는 프록시에서 위 세 경로만 내부 서버에 전달합니다. Node 서버 자체에 Sites 로그인 기능은 없습니다. 관리 가능한 동일 출처에서만 경로를 전환하세요. 기존 호스트에서 경로 전환을 지원하는지는 배포 전에 확인해야 합니다. 쿼리 문자열과 인증 정보는 로그에 남기지 마세요.
3. 선택 사항인 `SERPAPI_KEY`, `SERPAPI_PRODUCT_DETAILS`, `KOR_DATA_FEED_ENABLED`, `KOR_DATA_FEED_KEY`, `DISABLE_PERSONAL_SOURCES`는 운영자가 서버 환경에만 제공합니다. 설정 변경 후 프로세스를 재시작합니다. 마지막 값은 일부 국내 판매처만 제어하므로 오프라인 실험에는 반드시 `--offline`을 사용하세요.
4. 응답 본문·상태, 429·Retry-After, 중복 요청과 오류 복구를 비교합니다. 이상 시 기존 웹 경로로 되돌립니다. 여러 프로세스로 늘리기 전에 외부 판매처별 공통 호출 한도와 캐시를 별도로 설계합니다.
5. 브라우저 장부와 설정은 기기에 남습니다. 웹 주소의 프로토콜·호스트·포트가 바뀌면 기존 브라우저 저장소가 자동으로 이어지지 않으므로 전환 전에 백업과 복원을 검증하세요. 모바일에서 별도 API를 쓰려면 향후 빌드 시 `VITE_PICKPRICE_SERVER`에 허용된 HTTPS 주소를 지정하고 실제 기기에서 확인합니다. 기기 직접 조회 경로도 남아 있습니다.

## 공유 범위와 출처

검토용 폴더에는 실행에 필요한 소스, 웹 API 진입점, 서버 테스트, 출처 문서만 넣었습니다. 전체 앱, 사용자 데이터, 운영 키와 Git 이력은 제공하지 않습니다. 공유 시 이 폴더만 사용하고 공개 게시 전에 별도 검토를 거치세요. `private: true`는 패키지 게시 방지용입니다. GitHub에서 저장소를 만들 경우 공개 범위를 **Private**으로 직접 지정해야 합니다.

`lib/catalog8.ts`의 상품 메타데이터는 [Open Food Facts 기여자](https://world.openfoodfacts.org/)의 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 자료입니다. [기존 출처 기록](public/vision/ATTRIBUTION.txt)은 앱 전체의 출처 표기를 포함합니다. 사진·인식 모델 파일은 이 묶음에 포함하지 않았습니다.
