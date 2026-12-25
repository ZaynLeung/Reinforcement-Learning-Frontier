# Algorithms

[Home](../README.md)

## Value-Based Methods

Estimate the value of actions and derive a policy from those estimates.

| Year | Resource | Why it matters |
| --- | --- | --- |
| 2015 | [Human-level control through deep reinforcement learning](https://doi.org/10.1038/nature14236) | DQN applies neural action-value estimation and replay to Atari. |
| 1992 | [Q-learning](https://doi.org/10.1007/BF00992698) | Defines the off-policy tabular control algorithm. |

## Policy Gradient

Optimize a parameterized policy directly using gradients of expected return or a surrogate objective.

| Year | Resource | Why it matters |
| --- | --- | --- |
| 2017 | [Proximal Policy Optimization Algorithms](https://arxiv.org/abs/1707.06347) | Introduces practical surrogate objectives for stable policy updates. |
| 1992 | [Simple Statistical Gradient-Following Algorithms for Connectionist Reinforcement Learning](https://doi.org/10.1007/BF00992696) | Introduces the REINFORCE family of gradient estimators. |

## Actor-Critic

An actor chooses actions, while a critic estimates values or advantages to guide updates.

| Year | Resource | Why it matters |
| --- | --- | --- |
| 2018 | [Soft Actor-Critic](https://proceedings.mlr.press/v80/haarnoja18b.html) | Off-policy actor–critic with a maximum-entropy objective. |
| 2016 | [Asynchronous Methods for Deep Reinforcement Learning](https://proceedings.mlr.press/v48/mniha16.html) | Introduces asynchronous deep RL training, including A3C. |

## Model-Based RL

Use a known or learned dynamics model for planning or to generate experience for policy learning.

| Year | Resource | Why it matters |
| --- | --- | --- |
| 2023 | [Mastering Diverse Domains through World Models](https://arxiv.org/abs/2301.04104) | DreamerV3 learns behaviors from imagined trajectories in a latent world model. |
| 2018 | [Deep Reinforcement Learning in a Handful of Trials using Probabilistic Dynamics Models](https://arxiv.org/abs/1805.12114) | PETS combines uncertainty-aware dynamics models and trajectory sampling. |
