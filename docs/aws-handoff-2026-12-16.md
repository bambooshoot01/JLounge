# AWS 담당에게 — 12/16 업데이트 올리기

이번 업데이트: **캐치마인드 결과 화면 수정**, **📖 공부방 추가**.
**새 AWS 자원·환경 변수·DB 마이그레이션은 없어요.** 새 이미지를 올리고 ECS를 다시 배포하면 끝이에요.

> 시연 시간은 피해 주세요. 배포하는 5~10분 동안 공부방 버튼이 잠깐 안 될 수 있어요.

## 1. 이미지 올리기

랩 시작 → "AWS Details" 키로 AWS CLI 설정 → `git pull` 후 저장소 맨 위 폴더에서:

```bash
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <계정ID>.dkr.ecr.us-east-1.amazonaws.com
docker build --platform linux/amd64 -t jlounge .
docker tag jlounge:latest <계정ID>.dkr.ecr.us-east-1.amazonaws.com/jlounge:latest
docker push <계정ID>.dkr.ecr.us-east-1.amazonaws.com/jlounge:latest
```

`<계정ID>`는 랩 화면의 12자리 숫자예요.

## 2. ECS 다시 배포

ECS → 클러스터 → 서비스 → **[서비스 업데이트]** → **"새 배포 강제" 체크** → [업데이트]

- ⚠️ 이미지 이름이 `:latest` 그대로라서, **체크하지 않으면 새 이미지를 받지 않아요.**
- 다른 칸은 그대로 두세요. 배포 탭이 **완료**, 실행 중인 작업이 **2개**가 되면 끝이에요.
- 끝나면 열려 있던 브라우저는 **새로고침**하세요.

## 3. 확인 (일반 창 + 시크릿 창)

- [ ] `http://<ALB 주소>/health` → `{"data":{"redis":"ok","db":"ok"}}`
- [ ] 캐치마인드를 한 판 끝내면, 결과 카드에 **0이 아닌 점수**와 순위가 나온다
- [ ] [방 만들기]에서 **📖 공부방**을 고를 수 있고, 로비 이름표에 표시된다
- [ ] 한 창에서 [공부 시작] → 다른 창에서도 스탠드가 켜지고 시간이 올라간다. 공부 중엔 채팅이 막힌다
- [ ] ECS **작업** 하나를 [중지]해도, 다시 연결된 뒤 **공부 시간이 이어진다** (발표 시연용으로 추천)

## 막히면

| 증상 | 해결 |
| --- | --- |
| "방 종류"가 안 보여요 | 새로고침. 그래도 안 되면 2단계를 "새 배포 강제"를 체크해서 다시 |
| [공부 시작]이 반응이 없어요 | 아직 배포 중이에요. 완료된 뒤 새로고침 |
| `docker push` 권한 오류 | 랩 키가 만료됐어요. 새 키로 CLI 설정 후 ECR 로그인부터 다시 |
| `CROSSSLOT` 오류 | ElastiCache **클러스터 모드는 꺼야** 해요 (README ③) |

## 팀 공유

유튜브 영상을 화면 밖으로 빼고 소리만 내는 약관 예외가, 원래 **게임 중**에만 적용됐는데 이제 **공부방**에도 적용돼요. 보고서에 같이 적어 주세요. 자세한 규칙은 `docs/lounge-spec.md` 11장에 있어요.
