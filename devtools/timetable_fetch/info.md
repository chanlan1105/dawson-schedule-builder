To fetch timetable data:
------------------------

Steps to fetch timetable data:
1. Navigate to timetable thru Omnivox
2. Open Chrome Devtools
3. Network tab 
4. Enter "-" as the search query in Course Title/Number
5. Click on the result "search.php" in Chrome Devtools 
6. Copy request as fetch (Node.JS) and paste into `parser_fetch.js`
7. Run `parser_fetch.js` using `node`

To update webpage:
------------------

1. Search for the old timetable data filename (e.g. `w2027.json` in `functions/` and replace with the new filename).
2. Update the navbar heading in index.html.
3. Update current/last semester at the top of main.js.
4. `git commit`