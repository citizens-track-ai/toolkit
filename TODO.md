## Refactoring

1. content_collections

We no longer need content_collections. Remove the concept of a content_collections from the codebase and delete the current content-collections folders and templates or template elements associated with content collections. 

2. simplying content items

We want to remove the idea of different content element types (e.g. information, quiz, perspective etc.), and to stardise the breakdown of elements so that each element has the following.

* Title - used as the header of a slide, the headline on the front of a card, or the bolded heading in a handout view of the content
* Content - used as the body of a slide, body text on the front of a card if a 'reveal' is present or the back of the card when no reveal is given, and the text under the heading in a handout
* Reveal - used as the back of a card, content built on a slide after a click, or optional content that can be toggled on/off of a handout (show/hide extra information)
* Image - with alt text and attribution
* Source - short rich-text (i.e. allow links) added to the end of the speaker notes for slides or facilitator handouts
* Facilitator notes - used for the speaker notes of slides, or added as a column next to title, content and reveal in a facilitators agenda print view. 

At the top of any content entry (rather than at the element level) it should be possible to select whether this content should be available as slides, cards and/or worksheets. 

3. Attaching activities to Modules

Remove the idea of using a shortcode to embed activities or content items from the codebase. 

Instead, after the description for each section of a module, include space to 'link activities' with a way of make activities sequential, or choices between. 

For e.g. in the welcome stage of the Perspectives on AI module, AI in the Picture and Behind the headlines are choices, but orientation is always in included in the agenda.


4. Layout of activities

The template for editing activities should include separate boxes for: 

* Purpose
* Preparation

And then be followed by the timed agenda. 

This layout should be reflected on the viewing pages also.

Do not create timed agendas for existing activities. If you have to edit an activity to fit this new structure, save the old version as .md-backup and inform me so I can do the manual work of editing. 



5. Improved production of facilitators guide and slides

On a module page, it should be possible for a facilitator to select between any activity choices, and then be prompted to select any sub-choices (e.g. variations of the activity) with this resulting in the ability to generate:

* A full facilitators agenda - listing the module and activities in the correct order, and all the associated content in a faciltators agenda format 
* A full slide deck - with all the relevant content
* Links to print optional worksheets or card sets. 

---

6. Timed agenda

Add a field to the timed agenda entries for 'facilitators notes' which can be used to provide additional information.

In the page display of a timed agenda this should be displayed in-line under the agenda item decription in a box that can toggle on/off individually. 

In a printed agenda, facilitator notes should display in the facilitator notes column. 

---

7. Canvas type

Add 'Canvas' as a type for content alongside slides, cards and worksheets. 

With canvas content, in page and slide view, the image should display full width, with any associated content below it.

In card format, the image should cover the front of the card, with title, content and reveal on the reverse. 


---

8. Facilitators agenda format

For each activity page we want a 'print agenda' view that creates a single page printable PDF of the activity in a table format with columns: 

* Time
* Activity name
* Content
* Facilitator notes

And a toggle to also display 'Slide/resource breakdown' which, for any slide or canvas resources attached, would show slide-by-slide the content and facilitator notes nested under the timed agenda item.  

We need a way for the facilitator to set a start-time for the session (either 00:00 or a specific time) used for the timings, and to set a session length (based on the time range for the session), updating rounded activity times accordingly - but still allowing individual times to be edited.

There should be a way to permalink to the page with these paramaters set. 

9. Activity printed agenda layout 

In the print layout of the activity pages used three column version, with a single column for 'Activity & description' that displays the activity or slide title and then content below it, followed by any linked resources. 

10. In the print layout

* Above any linked content items for an agenda item include sub-head 'Resources' and make them clickable.
* For slide/resource breakdowns: 
    * Facilitator overview should display in Cols 2 and 3 (spanned) with no need for the facilitator overview heading
    * Slide 1, 2, 3 labels should be right-aligned rather than left-aligned in the Col 1 cells

Actually, for the content breakdown, nothing should be in column 1 - it should appear empty with white background. 

11. Agenda builder

I want a way to create arbitrary agendas built of module stages, activities and their options, and the ability to toggle specific elements of a content items off (e.g. to remove specific slides).

My suggestion is to implement this as a floating agenda builder tool (loaded only when wanted, so it doesn't interfere with pages by default).

It should be possible to open a module in the agenda builder, and then set the start time, tweak all the timings throughout, add in breaks, and get as an output:

* A timed slide deck for the whole session;
* A permalink to the full timed agenda

Suggest approach, noting anything this could replace in the current site setup

12. The agenda builder looks good - but can we explore a few tweaks.

1. When clicking 'Add to agenda' 

## NOTES

* When merging this handbook branch to staging and main - make sure the config.yml is updated to edit staging instead of handbook in future.

## TODO

* Re-run WCAG Accesibility Checks and update as required


## CONTENT WORK


* [ ] Action canvas section
* [ ] Action cards
* [ ] Work on finalising toolkit layouts



## Content development

Manual

- Update all the 'backup' options to have timed agendas
- Create a branches and timeline graphic

