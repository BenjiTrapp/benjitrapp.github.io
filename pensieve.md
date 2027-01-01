---
layout: default
---
Benjis [Pensieve](https://harrypotter.fandom.com/wiki/Pensieve) helps to persist some of my chaotic memories. The Pensieve (Denkarium on german) itself, is a magical device used to review these memories.

<p align="center">
<img width="600" src="/images/pensieve-cite.png">
</p>

---

{% include blog-search.html %}

---

<p align="center">
<img src="/images/pensieve.png">
</p>  

<br>
<br>

<div class="memories">
  {% for memory in site.memories %}
    <article class="memory">

      <h1><a href="{{ site.baseurl }}{{ memory.url }}">{{ memory.title }}</a></h1>

      <div class="entry">
        {% include excerpt.html html=memory.excerpt index=forloop.index url=memory.url %}
      </div>

      <a href="{{ site.baseurl }}{{ memory.url }}" class="read-more">Read More</a>
    </article>
  {% endfor %}
</div>

<p align="center">
<img src="/images/mischief-managed.png">
</p>
