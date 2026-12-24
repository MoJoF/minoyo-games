//! Робот-пылесос: с базы едет к ближайшему пятну зала, убирает его и возвращается. Клиент: cleaning/robot.js.

use super::customers::{customer_passable, Area};
use super::economy::Phase;
use super::staff::Job;
use super::walk::{Body, Dir, Route};
use super::world::{tile, Id};
use super::{Game, HALL};

/// Скорость, px/с, и сколько секунд убирает одно пятно.
const ROBOT_SPEED: f64 = 40.0;
const ROBOT_CLEAN_SECONDS: f64 = 8.0;

#[derive(Clone)]
pub struct Bot {
    pub body: Body,
    /// Пятно, к которому едет.
    pub dirt: Option<Id>,
    /// Сколько секунд осталось убирать; 0 — не убирает.
    pub timer: f64,
}

impl Game {
    /// К этому пятну уже едет робот.
    pub(super) fn is_taken_by_robot(&self, dirt: &Id) -> bool {
        self.scenes[HALL].objects.iter().filter_map(|o| o.bot.as_ref()).any(|b| b.dirt.as_ref() == Some(dirt))
    }

    pub(super) fn update_robots(&mut self, dt: f64) {
        if !matches!(self.day.phase, Phase::Open | Phase::Closed) {
            return;
        }
        for index in 0..self.scenes[HALL].objects.len() {
            let object = &mut self.scenes[HALL].objects[index];
            if object.equip != super::Equip::RobotVacuum {
                continue;
            }
            let base = tile(object.col, object.row);
            let mut bot = object.bot.take().unwrap_or_else(|| Bot { body: Body::at(base, Dir::Down), dirt: None, timer: 0.0 });
            bot.body.is_moving = false;
            if object.broken.is_none() {
                self.update_robot(dt, &mut bot, base);
            }
            self.scenes[HALL].objects[index].bot = Some(bot);
        }
    }

    fn update_robot(&mut self, dt: f64, bot: &mut Bot, base: super::Tile) {
        let hall = &self.scenes[HALL];
        let mut spot = hall.dirt.iter().find(|d| Some(&d.id) == bot.dirt.as_ref());
        if spot.is_none() {
            bot.timer = 0.0;
            let cleaned = |id: &Id| self.staff.tasks().any(|t| matches!(&t.job, Job::Clean { dirt, .. } if dirt == id));
            let is_free = |id: &Id| !self.is_taken_by_robot(id) && !cleaned(id) && !self.is_cleaned_by_player(id);
            spot = hall.dirt.iter().filter(|d| is_free(&d.id)).min_by_key(|d| d.at.distance(bot.body.tile()));
            bot.dirt = spot.map(|d| d.id.clone());
        }
        let mut drive = |goal, route| bot.body.walk_to(dt, &hall.map, customer_passable(hall, Area::Inside), &[goal], route, ROBOT_SPEED);
        let Some(spot) = spot else {
            drive(base, Route::to("base"));
            return;
        };
        if bot.timer == 0.0 {
            if drive(spot.at, Route::object("dirt", &spot.id)) {
                bot.timer = ROBOT_CLEAN_SECONDS;
            }
            return;
        }
        bot.timer -= dt;
        if bot.timer > 0.0 {
            return;
        }
        bot.timer = 0.0;
        if let Some(id) = bot.dirt.take() {
            self.scenes[HALL].remove_dirt(&id);
            self.stats.dirt_cleaned += 1;
        }
    }
}
