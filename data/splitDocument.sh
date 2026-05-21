#!/bin/bash

script_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
file="$script_dir/730_2026_istruzioni_agg 13 05 2026.pdf"
output_dir="$script_dir/pages"
total_pages=175

mkdir -p "$output_dir"

for i in $(seq 1 $total_pages); do
  output_file="$output_dir/page_$i.txt"
  pdftotext -f $i -l $i -layout "$file" "$output_file"
done