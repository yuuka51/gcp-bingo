# Google Cloud公式アイコンの配置

Google Cloudの公式アイコンはリポジトリへコミットしません。本番を準備する担当者が、[Google Cloud Architecture Center](https://cloud.google.com/architecture/icons)から公式アイコン一式を取得し、利用条件を確認したうえで `public/icons/` に配置します。

## 手順

1. 公式ページからアイコン一式を取得する。
2. SVGを次の対応表のファイル名へ変更する。
3. `public/icons/` へ配置する。
4. `public/samples/topics.sample.json` を読み込み、全30件が表示されることを確認する。
5. 見つからないアイコンは `placeholder.svg` のまま運用できる。

`public/icons/` は `.gitignore` の対象で、`placeholder.svg` とこのディレクトリのREADMEだけを追跡します。

## `iconKey` とファイル名

| iconKey | ファイル名 |
|---|---|
| compute-engine | `compute-engine.svg` |
| cloud-run | `cloud-run.svg` |
| gke | `gke.svg` |
| app-engine | `app-engine.svg` |
| cloud-functions | `cloud-functions.svg` |
| cloud-storage | `cloud-storage.svg` |
| cloud-sql | `cloud-sql.svg` |
| alloydb | `alloydb.svg` |
| spanner | `spanner.svg` |
| firestore | `firestore.svg` |
| bigtable | `bigtable.svg` |
| memorystore | `memorystore.svg` |
| bigquery | `bigquery.svg` |
| dataflow | `dataflow.svg` |
| dataproc | `dataproc.svg` |
| pubsub | `pubsub.svg` |
| composer | `composer.svg` |
| looker | `looker.svg` |
| vertex-ai | `vertex-ai.svg` |
| vision-ai | `vision-ai.svg` |
| speech-to-text | `speech-to-text.svg` |
| translation | `translation.svg` |
| vpc | `vpc.svg` |
| cloud-load-balancing | `cloud-load-balancing.svg` |
| cloud-cdn | `cloud-cdn.svg` |
| cloud-dns | `cloud-dns.svg` |
| iam | `iam.svg` |
| secret-manager | `secret-manager.svg` |
| cloud-logging | `cloud-logging.svg` |
| cloud-monitoring | `cloud-monitoring.svg` |
| cloud-build | `cloud-build.svg` |
| artifact-registry | `artifact-registry.svg` |
| cloud-scheduler | `cloud-scheduler.svg` |
| cloud-tasks | `cloud-tasks.svg` |
| eventarc | `eventarc.svg` |
| cloud-armor | `cloud-armor.svg` |
| cloud-kms | `cloud-kms.svg` |
| cloud-deploy | `cloud-deploy.svg` |
| workflows | `workflows.svg` |
| cloud-trace | `cloud-trace.svg` |
| document-ai | `document-ai.svg` |
| filestore | `filestore.svg` |
