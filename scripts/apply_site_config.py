"""Write the day from public/js/shared/site-config.js into the HTML's fixed words.

Run after changing the config: py -3 scripts/apply_site_config.py
(The scripts read the people from the config directly; only the HTML is written.)
"""
import site_config


def main() -> None:
    words = site_config.values(site_config.load())
    for page in site_config.PAGES:
        path = site_config.PUBLIC / page
        before = path.read_bytes().decode('utf-8')
        after = site_config.apply(before, words)
        if after != before:
            path.write_bytes(after.encode('utf-8'))
            print(f'updated public/{page}')
    print('site config applied')


if __name__ == '__main__':
    main()
