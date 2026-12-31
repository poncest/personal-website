## Beyond the Weekly Chart: two charts about my charts
## Run from the personal-website project root.
## Input:  behind_the_viz/btv_2026_retrospective/charts_2026.csv (one row per challenge chart)
## Output: btv_2026_retrospective.png        (article: the year by week)
##         btv_2026_retrospective_social.png (LinkedIn: a chart made of charts)

suppressPackageStartupMessages({
  library(dplyr); library(purrr); library(tibble); library(readr)
  library(ggplot2); library(here); library(ragg)
})
source(here("R/utils/fonts.R"))
setup_fonts()
fonts <- get_font_families()

out_dir <- here("behind_the_viz/btv_2026_retrospective")

# DATA ----------------------------------------------------------------
challenges <- c("TidyTuesday", "MakeoverMonday", "30DayChartChallenge", "Storytelling with Data")
charts <- read_csv(file.path(out_dir, "charts_2026.csv"), show_col_types = FALSE)

# GUARDS ----------------------------------------------------------------
by_month <- table(format(charts$date, "%m"))
stopifnot(
  nrow(charts) == 146, !anyDuplicated(charts$id),
  as.integer(table(factor(charts$challenge, challenges))) == c(52, 51, 30, 13),
  by_month[["04"]] == 39, max(by_month[names(by_month) != "04"]) == 12,
  all(format(charts$date[charts$challenge == "30DayChartChallenge"], "%m") == "04")
)
message("guards: all passed")

# STYLE ----------------------------------------------------------------
col_bg <- "#F5F3EE"; col_ink <- "#2C2825"; col_second <- "#655C55"
col_mark <- "#8F857B"; col_accent <- "#722F37"

theme_fun <- function(title, subtitle, caption, pad) {
  theme_void() + theme(
    plot.background = element_rect(fill = col_bg, color = NA),
    plot.margin = pad,
    plot.title = element_text(family = fonts$title_1, size = title, color = col_ink, margin = margin(b = 6)),
    plot.subtitle = element_text(family = fonts$text, size = subtitle, color = col_second, lineheight = 1.2, margin = margin(b = 12)),
    plot.caption = element_text(family = fonts$text, size = caption, color = col_second, hjust = 0, lineheight = 1.25, margin = margin(t = 10)),
    plot.title.position = "plot", plot.caption.position = "plot"
  )
}

save_chart <- function(plot, file, width, height) {
  agg_png(file.path(out_dir, file), width = width, height = height, units = "in", res = 320, background = col_bg)
  print(plot); invisible(dev.off())
}

# ARTICLE CHART: the year by week ---------------------------------------
weeks <- charts |>
  mutate(week = as.Date(cut(date, "week", start.on.monday = TRUE)), daily = challenge == "30DayChartChallenge") |>
  arrange(week, daily) |>
  mutate(k = row_number(), .by = week) |>
  mutate(w = as.numeric(week - min(week)) / 7)

months <- tibble(date = as.Date(sprintf("2026-%02d-01", 1:12)), lab = substr(month.abb, 1, 1)) |>
  mutate(w = as.numeric(date - min(weeks$week)) / 7)

p_weeks <- ggplot(weeks, aes(w, k)) +
  geom_tile(aes(fill = if_else(daily, col_accent, col_mark)), width = 0.84, height = 0.88) +
  annotate("segment", x = -0.45, xend = 52.45, y = 0.36, yend = 0.36, color = "#C9C1B4", linewidth = 0.4) +
  geom_text(data = months, aes(w - 0.4, -0.35, label = lab), hjust = 0, family = fonts$text, size = 5.2, color = col_second) +
  annotate("text", x = 19, y = 10.4, label = "Seemed like a good\nidea at the time.", hjust = 0, vjust = 1,
           family = fonts$text, fontface = "bold", size = 7.6, color = col_accent, lineheight = 1.05) +
  annotate("text", x = 19, y = 7.35, label = "April: 30 daily charts,\nplus the usual 9.", hjust = 0, vjust = 1,
           family = fonts$text, size = 5.6, color = col_second, lineheight = 1.1) +
  scale_fill_identity() +
  coord_cartesian(clip = "off", expand = FALSE, xlim = c(-0.5, 52.5), ylim = c(-0.8, 10.6)) +
  labs(
    title = "Apparently, I made 146 challenge charts this year",
    subtitle = "Each block is one chart, stacked by the week I posted it.",
    caption = "Red: 30DayChartChallenge. Brown: my other three challenges."
  ) +
  theme_fun(25.5, 16, 13.5, margin(16, 18, 14, 18))

save_chart(p_weeks, "btv_2026_retrospective.png", 7.5, 5.4)

# LINKEDIN CHART: a chart made of charts ---------------------------------
# Each miniature is drawn in a 0-1 box: r = rectangles, l = lines, p = points
box  <- function(x0, x1, y0, y1, tone = "dark") tibble(kind = "r", x0, x1, y0, y1, tone, g = 0)
line <- function(x, y, g = 1, tone = "dark") tibble(kind = "l", x0 = x, y0 = y, tone, g = g)
dots <- function(x, y, tone = "dark") tibble(kind = "p", x0 = x, y0 = y, tone, g = 0)
grid_of <- function(nx, ny, f) pmap_dfr(expand.grid(i = seq_len(nx) - 1, j = seq_len(ny) - 1), f)
ring <- pi / 2 + 2 * pi * (0:5) / 5

minis <- list(
  Bar = box(.16, c(.84, .66, .5, .34), c(.68, .51, .34, .17), c(.81, .64, .47, .3)),
  Line = bind_rows(line(c(.15, .33, .5, .68, .86), c(.6, .5, .52, .36, .3), 2, "light"),
                   line(c(.15, .33, .5, .68, .86), c(.25, .42, .36, .66, .8))),
  `Mixed panels` = bind_rows(box(c(.16, .27, .38), c(.24, .35, .46), .2, c(.5, .75, .62)),
                             line(c(.56, .66, .76, .87), c(.3, .55, .48, .78))),
  `Scatter / dot` = dots(c(.2, .3, .38, .47, .55, .63, .74, .83, .68), c(.25, .42, .3, .55, .44, .66, .58, .8, .35)),
  Distribution = box(seq(.16, .76, .1), seq(.24, .84, .1), .17, c(.27, .42, .66, .82, .62, .38, .25)),
  `Slope / dumbbell` = bind_rows(line(c(.25, .75), c(.7, .5), 2, "light"), line(c(.25, .75), c(.5, .24), 3, "light"),
                                 line(c(.25, .75), c(.3, .78)), dots(c(.25, .75), c(.3, .78))),
  Composition = box(c(.16, .54, .54, .71), c(.51, .86, .68, .86), c(.18, .52, .18, .18), c(.82, .82, .48, .48),
                    c("dark", "light", "light", "dark")),
  `Heatmap / matrix` = grid_of(4, 3, \(i, j) box(.16 + i * .18, .32 + i * .18, .18 + j * .22, .38 + j * .22,
                                                 if ((i * 2 + j * 3) %% 4 < 2) "dark" else "light")),
  `Network / flow` = bind_rows(line(c(.22, .5, .8, .52, .22), c(.5, .76, .6, .26, .5), 1, "light"),
                               dots(c(.22, .5, .52, .8), c(.5, .76, .26, .6))),
  Table = bind_rows(box(.16, .86, .7, .82),
                    grid_of(3, 3, \(i, j) box(.16 + i * .25, .34 + i * .25, .2 + j * .16, .27 + j * .16, "light"))),
  Map = bind_rows(line(c(.2, .34, .5, .66, .84, .78, .6, .42, .26, .2), c(.55, .8, .7, .82, .6, .32, .2, .3, .24, .55)), dots(.55, .5)),
  Area = box(seq(.16, .8, .04), seq(.205, .845, .04), .17,
             .17 + .6 * c(.2, .28, .4, .5, .55, .52, .45, .42, .48, .6, .75, .9, 1, .98, .9, .85, .8)),
  Other = bind_rows(line(.5 + .36 * cos(ring), .48 + .4 * sin(ring), 1, "light"),
                    line(.5 + c(.34, .16, .28, .3, .14, .34) * cos(ring), .48 + c(.36, .18, .3, .32, .16, .36) * sin(ring), 2))
)
stopifnot(all(charts$chart_type %in% names(minis)))

n_col <- 13; row_h <- 0.86; head_h <- 0.98; cell_w <- 0.9; cell_h <- 0.74
type_order <- names(sort(table(charts$chart_type), decreasing = TRUE))
n_rows <- c(4, 4, 3, 1)
block_top <- -(cumsum(c(0, n_rows)) * row_h + (0:4) * head_h)   # top of each header line

cells <- charts |>
  mutate(b = match(challenge, challenges)) |>
  arrange(b, match(chart_type, type_order), date) |>
  mutate(i = row_number() - 1, .by = b) |>
  mutate(x = i %% n_col, y = block_top[b] - head_h + 0.12 - i %/% n_col * row_h - cell_h + 0.1, hot = FALSE)

# The extra card: this chart, drawn inside itself
y_hot <- block_top[5] - head_h + 0.12 - cell_h + 0.1
span_y <- -(y_hot)
mini_self <- bind_rows(cells |> transmute(x, y), tibble(x = 0, y = y_hot)) |>
  transmute(kind = "r", x0 = .28 + x / 13 * .44, x1 = x0 + .026, y0 = .06 + (y - y_hot) / span_y * .84, y1 = y0 + .036, tone = "dark", g = 0)
minis$self <- mini_self

cells <- bind_rows(cells |> select(chart_type, x, y, hot),
                   tibble(chart_type = "self", x = 0, y = y_hot, hot = TRUE)) |>
  mutate(id = row_number())
stopifnot(nrow(cells) == 147)

shapes <- pmap_dfr(cells, \(chart_type, x, y, hot, id) minis[[chart_type]] |>
    mutate(across(any_of(c("x0", "x1")), \(v) x + v * cell_w), across(any_of(c("y0", "y1")), \(v) y + v * cell_h), id = id, hot = hot)) |>
  mutate(col = case_when(hot ~ col_accent, tone == "light" ~ "#B9AE9F", TRUE ~ "#6A5F56"), grp = paste(id, g))

heads <- tibble(y = block_top, n = c("52", "51", "30", "13", "+1"),
                name = c(challenges, "This one"), col = c(rep(col_ink, 4), col_accent))

p_minis <- ggplot() +
  geom_rect(data = cells, aes(xmin = x, xmax = x + cell_w, ymin = y, ymax = y + cell_h, color = if_else(hot, col_accent, "#D3CABB")),
            fill = "#FDFCF9", linewidth = 0.4) +
  geom_rect(data = filter(shapes, kind == "r"), aes(xmin = x0, xmax = x1, ymin = y0, ymax = y1, fill = col)) +
  geom_path(data = filter(shapes, kind == "l"), aes(x0, y0, group = grp, color = col), linewidth = 0.85, lineend = "round", linejoin = "round") +
  geom_point(data = filter(shapes, kind == "p"), aes(x0, y0, color = col), size = 1.25) +
  geom_text(data = heads, aes(0, y - 0.36, label = n, color = col), family = fonts$title_1, size = 12, hjust = 0) +
  geom_text(data = heads, aes(1.05, y - 0.36, label = name, color = col), family = fonts$text, size = 6.4, hjust = 0) +
  scale_color_identity() + scale_fill_identity() +
  coord_fixed(clip = "off", expand = FALSE, xlim = c(0, 12.9), ylim = c(y_hot, 0)) +
  labs(
    title = "Technically, this makes 147",
    subtitle = "I made 146 challenge charts in 2026. Then I made a chart about them.",
    caption = "Miniatures show each chart's type, not its data.  |  Steven Ponce  |  stevenponce.netlify.app"
  ) +
  theme_fun(42, 18, 12.5, margin(22, 26, 18, 26))

save_chart(p_minis, "btv_2026_retrospective_social.png", 10, 12.5)
message("saved: article and LinkedIn charts")
