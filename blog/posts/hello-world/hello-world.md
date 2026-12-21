---
title: Hello World
subtitle: Why and how I made this site.
description: My first blog post. Here's why I set it up and how it works for me.
date: 2026-12-01
categories:
  - web
  - personal
image: cornish-beach.jpg
tags:
  - writing
---
Writing online is something I've fancied having a crack at for a long old while. I've found the motivation now, thanks to reading Sourish's [blog post](https://sourish.com/why) about why he made a site. Something between the chill nature of his post and the meta matter of George Orwell's [Why I Write](https://www.orwellfoundation.com/the-orwell-foundation/orwell/essays-and-other-works/why-i-write/) seemed a natural place to start.

## why i like writing
Writing is a tool for thought. To distil it, extend it, share it, (bop it,) explore it and challenge it. Not quite as Orwell put it, it's a joy in and of itself, it feeds the ego, it helps one remember and it's a force for change.

Back when I was applying to university a friend pointed me toward this [essay on how to write essays](https://essay.app/guide/). One evening we both got obscenely intoxicated and he got himself in a pickle. I thought of this essay and the value of the pen as an extension of the mind. I kept track of my thoughts with my notes app and in doing so was able to help said friend out. It struck me that, sober, I could also think much further with a pen.
I also just want to get up my creation-consumption ratio so I am more of an active thinker.

## why i got a site
I've heard the British Dream is owning a piece of land. That's rather spenny in this day and age so I've opted for e-real-estate. Ignoring that I'm renting my domain, the web will do for now. It gives me greater control over my internet presence - a permanent address for me so I have portability and don't have to worry about being stuck with a shite host.

This site is a piece of me. Something demonstrating my character. Having it to point to for others to grok me comes in handy. I hope that it will act as a serendipity engine, helping me meet new lovely folks with shared interests.

The blog's name, Babissimo, is a name bestowed upon me by my father. `.com` and `.net` are the two TLDs with regulated prices and `.com` was taken so that settled that. The old school cyber vibes of `.net` have really grown on me. I'm out here surfing the net, exploring the information superhighway.

## how the sausage is made
I wanted a blog set-up that is a pleasure, convenient and free. This is what I landed on. I have a drafts folder and posts folder in Obsidian. They sync with my homeserver. On a timer, changes there update a staging version of the blog and the production version too which are both built with git and Quarto. I vibed the whole thing together based on tools that seem to give good structure. 
```mermaid
flowchart TB
    devices["My devices with Obsidian"]
    pi["Homeserver"]
    github["GitHub"]
    site(["babissimo.net"])

    devices <-->|"Syncthing"| pi
    pi -.->|"private preview of drafts"| devices
    pi -->|"finished posts, by git"| github
    github -->|"Quarto builds the site"| site
```

## what i might write
I'm thinking on tech, maths, AI, life, nature, fiction, food, media and daft anecdotes.
Thank you for checking this out. I hope it has given you a little insight into me and into this place. Feel free to reach out. :)

Alex, Certified Human