# Настоящие файлы Aseprite для проверки

Сохранены самим Aseprite, взяты без изменений из опубликованных крейтов вместе с их лицензиями:

- `combine`: [aseprite-loader](https://crates.io/crates/aseprite-loader) 0.4.2, MIT или Apache-2.0;
- `tiles`: [bevy_ase](https://crates.io/crates/bevy_ase) 0.6.0, MIT, © 2020 Alpine Alpaca Games;
- остальные: [aseprite-io](https://crates.io/crates/aseprite-io) 0.2.0, MIT или Apache-2.0.

Проверки в `../aseprite.rs` читают каждый файл этой папки двумя чужими читалками и сравнивают с нашей.
