# Data sources and availability

The data used in this repository comes from third parties and follows its
original sources' terms. The license for my code and charts doesn't cover it.

The files below are not included here. This page says where the data comes
from and how to get it.

## Book reviews: *One Hundred Years of Solitude*

| | |
|---|---|
| Files | `data/goodreads_reviews_full.csv`<br>`data/librarything_reviews_full.csv` |
| Used in | [swd_2025_01](https://stevenponce.netlify.app/data_visualizations/SWD%20Challenge/2025/swd_2025_01.html) |
| Sources | [Goodreads](https://www.goodreads.com/book/show/320.One_Hundred_Years_of_Solitude) and [LibraryThing](https://www.librarything.com/work/5864), January 2025 |
| Available | Not from this repository. The reviews can be read on both sites |
| Limits | The reviews belong to the people who wrote them, and both sites restrict collecting and republishing them |

Without these files, the chart can't be fully reproduced from the code alone.

## New Year's resolution tweets

| | |
|---|---|
| File | `data/MakeoverMonday/2026/New_Year_Resolutions.csv` |
| Used in | [mm_2026_50](https://stevenponce.netlify.app/data_visualizations/MakeoverMonday/2026/mm_2026_50.html) |
| Source | CrowdFlower, "Data for Everyone", via [Kaggle](https://www.kaggle.com/datasets/andrewmvd/new-years-resolutions) (MakeoverMonday 2026, week 50) |
| Available | Yes: download it from Kaggle and save it at the path above |
| Check | MD5 `2448821780ac0217199cf2b71d1ee3e4` |
| Limits | The file holds full posts written by other people. X's guidance for its data is to share post IDs, not full posts |

## Himalayan expeditions

| | |
|---|---|
| Files | `data/MakeoverMonday/2026/himalayan_members.csv`<br>`data/MakeoverMonday/2026/himalayan_expeditions.csv`<br>`data/MakeoverMonday/2026/himalayan_peaks.csv` |
| Used in | [mm_2026_48](https://stevenponce.netlify.app/data_visualizations/MakeoverMonday/2026/mm_2026_48.html) |
| Source | [The Himalayan Database](https://www.himalayandatabase.com/), as published by [TidyTuesday, 2020-09-22](https://github.com/rfordatascience/tidytuesday/tree/main/data/2020/2020-09-22) (MakeoverMonday 2026, week 48) |
| Available | Yes: download `members.csv`, `expeditions.csv` and `peaks.csv` from TidyTuesday, add `himalayan_` to each name and save them at the paths above. The values are identical |
| Limits | The Himalayan Database sets its own terms for republishing its data |
